import { esAvFinalizado, esConfirmacionSenal, esDetenido, esEstadoSalaAv, esInicioAv, esRecibirSenal, esRevision, leerAcuse, normalizarSenalSaliente } from '../av'
import type { Acuse, CodigoAv, ConfiguracionIce, EstadoSalaAv, InicioAv, Medios, ParAv, RecibirSenal, Senal, ServidorIce } from '../../types/av'
import type { SocketSala } from './salaTiempoReal'

// US-12 (TS-03): controlador de la sesión audiovisual de UNA sala. Usa la conexión Socket.IO de la sala, pide el alta con
// «av:iniciar», crea un simple-peer por par que asigna el servidor y le entrega solo las señales que el contrato admite.
// Es independiente de React: el hook useAudioVideo lo conecta con la interfaz.
export type FaseAv = 'apagado' | 'conectando' | 'activo' | 'error'
export type EstadoPar = 'negociando' | 'conectado' | 'fallido'
export type VistaPar = { parId: string; remotoAvId: string; estado: EstadoPar; flujo: MediaStream | null }
export type VistaAv = {
  fase: FaseAv; mensaje: string; codigo?: CodigoAv; conexionAvId: string | null
  mediosSinConfirmar?: boolean
  estado: EstadoSalaAv | null; pares: VistaPar[]; version: number
}
export const VISTA_AV_INICIAL: VistaAv = { fase: 'apagado', mensaje: '', conexionAvId: null, estado: null, pares: [], version: 0 }

export type PeerAv = {
  signal(dato: unknown): void
  destroy(): void
  // Cambia la pista de un emisor que ya existe: no renegocia, así que el servidor no ve nada.
  replaceTrack(anterior: MediaStreamTrack, nueva: MediaStreamTrack | null, flujo: MediaStream): void
  reemplazarVideo?(anterior: MediaStreamTrack, nueva: MediaStreamTrack, flujo: MediaStream): Promise<void>
  on(evento: string, manejador: (...argumentos: any[]) => void): unknown // eslint-disable-line @typescript-eslint/no-explicit-any
}
export type FabricaPeer = (opciones: { initiator: boolean; stream?: MediaStream; config: { iceServers: ServidorIce[] } }) => PeerAv

export type ControladorAv = {
  unirse(flujo: MediaStream | null, medios: Medios): void
  salir(): void
  declararMedios(medios: Medios): void
  reintentarMedios(): void
  // Cambia una pista en todos los pares sanos. Devuelve false si alguno no pudo (hay que reconstruir la sesión).
  reemplazarPista(anterior: MediaStreamTrack, nueva: MediaStreamTrack): boolean
  reemplazarVideo(anterior: MediaStreamTrack, nueva: MediaStreamTrack): Promise<boolean>
  reintentar(): void
  alSalaConfirmada(): void
  alPerderConexion(): void
  destruir(): void
}

type Opciones = {
  socket: SocketSala; salaId: string; crearPeer: FabricaPeer; alCambiar: (vista: VistaAv) => void
  retardoMedios?: (codigo?: CodigoAv) => number
  esperaAcuseMs?: number; esperaAltaMs?: number; esperaNegociacionMs?: number; retardoReconstruccion?: () => number
}
type EntradaPar = {
  parId: string; remotoAvId: string; iniciador: boolean; peer: PeerAv; estado: EstadoPar; flujo: MediaStream | null
  secuencia: number; ultimaEntrante: number; ofertaEnviada: boolean; respuestaEnviada: boolean; cerrado: boolean
  temporizador: ReturnType<typeof setTimeout> | undefined; limpiar?: () => void
}
type Salida = { entrada: EntradaPar; senal: Senal; gen: number }
type Fallo = { ok: false; codigo?: CodigoAv; error: string }

// El servidor espera 2 s el acuse del destinatario; el cliente espera más (TS-03.md recomienda 4 s).
const ESPERA_ACUSE_MS = 4000
const ESPERA_ALTA_MS = 10_000
// Plazo propio para que un par llegue a «conectado» (no viene del backend).
const ESPERA_NEGOCIACION_MS = 20_000
// El servidor admite 32 acuses en vuelo por participación; se deja margen.
const MAX_EN_VUELO = 16
const MAX_COLA_PAR = 16
const MAX_COLA_TOTAL = 64
const CODIGOS_TERMINALES: CodigoAv[] = ['AUTENTICACION_REQUERIDA', 'SESION_EXPIRADA', 'FUERA_DE_SALA', 'SALA_NO_DISPONIBLE']

const mismosMedios = (a: Medios | undefined, b: Medios) =>
  a?.camara === b.camara && a.microfono === b.microfono && !!a.presentando === !!b.presentando

const M = {
  sinConexion: 'Sin conexión con el servidor. Cuando vuelva, conectaremos tu cámara y tu micrófono.',
  sinRespuesta: 'El servidor no respondió a tiempo. Intenta de nuevo.',
  respuestaInvalida: 'Recibimos una respuesta inesperada del servidor. Intenta de nuevo.',
  entrega: 'No pudimos completar la conexión con otro participante. Puedes seguir usando el chat.',
  sinWebrtc: 'Tu navegador no permite conectar la cámara y el micrófono.',
  reconectando: 'Se perdió la conexión. Estamos reconectando tu cámara y tu micrófono.',
  expirada: 'Tu sesión de cámara y micrófono expiró. Recarga la página para volver a conectarte.',
  salaEliminada: 'La sala se eliminó.',
}

export function crearControladorAv({
  socket, salaId, crearPeer, alCambiar, esperaAcuseMs = ESPERA_ACUSE_MS, esperaAltaMs = ESPERA_ALTA_MS,
  retardoMedios = codigo => codigo === 'LIMITE_EXCEDIDO' ? 10_000 : 750,
  esperaNegociacionMs = ESPERA_NEGOCIACION_MS, retardoReconstruccion = () => 500 + Math.random() * 1500,
}: Opciones): ControladorAv {
  let fase: FaseAv = 'apagado'
  let mensaje = ''
  let codigo: CodigoAv | undefined
  let version = 0
  let deseado: { flujo: MediaStream | null; medios: Medios } | null = null
  let salaLista = false
  let destruido = false
  // Cada vez que se cierra la sesión local cambia la generación: lo que responda después de ese momento se descarta.
  let generacion = 0
  let altaEnCurso = false
  let reconstruccionHecha = false
  let temporizadorReconstruccion: ReturnType<typeof setTimeout> | undefined
  let publicandoMedios = false
  let mediosSinConfirmar = false
  let reintentoMedios: ReturnType<typeof setTimeout> | undefined
  let conexionAvId: string | null = null
  let ice: ConfiguracionIce | null = null
  let snapshot: EstadoSalaAv | null = null
  let revision = -1
  let snapshotTemprano: EstadoSalaAv | null = null
  let vuelo = { n: 0 }
  let salida: Salida[] = []
  const pares = new Map<string, EntradaPar>()
  const colas = new Map<string, RecibirSenal[]>()

  function emitir() {
    if (destruido) return
    version += 1
    alCambiar({
      fase, mensaje, codigo, conexionAvId, estado: snapshot, version, mediosSinConfirmar,
      pares: [...pares.values()].map(({ parId, remotoAvId, estado, flujo }) => ({ parId, remotoAvId, estado, flujo })),
    })
  }
  function poner(nuevaFase: FaseAv, texto = '', nuevoCodigo?: CodigoAv) {
    fase = nuevaFase; mensaje = texto; codigo = nuevoCodigo
    emitir()
  }

  // Emite con acuse y plazo. Si no hay conexión NO emite: Socket.IO guardaría el paquete y lo enviaría al reconectar,
  // cuando ya pertenecería a una generación anterior.
  function pedir<T>(evento: string, datos: unknown, validar: (valor: unknown) => valor is T, espera = esperaAcuseMs): Promise<Acuse<T> | Fallo> {
    return new Promise(resolver => {
      if (!socket.connected) { resolver({ ok: false, error: M.sinConexion }); return }
      let terminado = false
      const plazo = setTimeout(() => { terminado = true; resolver({ ok: false, error: M.sinRespuesta }) }, espera)
      socket.emit(evento, datos, (respuesta: unknown) => {
        if (terminado) return
        terminado = true
        clearTimeout(plazo)
        resolver(leerAcuse(respuesta, validar) ?? { ok: false, error: M.respuestaInvalida })
      })
    })
  }
  function confirmarMedios() {
    if (!mediosSinConfirmar) return
    mediosSinConfirmar = false
    emitir()
  }

  // Solo hay una declaración en vuelo. Al responder, se contrasta con el último estado local.
  async function declarar(reintentar = true) {
    if (!conexionAvId || !deseado || publicandoMedios || reintentoMedios !== undefined) return
    const gen = generacion
    const revisionInicial = revision
    const medios = deseado.medios
    publicandoMedios = true
    const resultado = await pedir('av:medios', { salaId, conexionAvId, medios }, esRevision)
    if (gen !== generacion || !deseado) return
    publicandoMedios = false

    if (!resultado.ok && resultado.codigo === 'CONEXION_OBSOLETA') {
      solicitarReconstruccion(resultado.error, resultado.codigo)
      return
    }

    // El servidor publica antes de responder. Un snapshot posterior también confirma si se perdió el acuse.
    const publicados = snapshot?.participantes.find(p => p.conexionAvId === conexionAvId)?.medios
    const confirmado = resultado.ok || (revision > revisionInicial && mismosMedios(publicados, medios))
    if (confirmado) {
      if (mismosMedios(medios, deseado.medios)) confirmarMedios()
      else void declarar()
      return
    }
    if (reintentar) {
      reintentoMedios = setTimeout(() => {
        reintentoMedios = undefined
        const actuales = snapshot?.participantes.find(p => p.conexionAvId === conexionAvId)?.medios
        if (deseado && revision > revisionInicial && mismosMedios(actuales, deseado.medios)) confirmarMedios()
        else void declarar(false)
      }, retardoMedios(resultado.codigo))
      return
    }
    mediosSinConfirmar = true
    emitir()
    if (!mismosMedios(medios, deseado.medios)) void declarar()
  }
  const detenerRemoto = (id: string) => { if (socket.connected) void pedir('av:detener', { salaId, conexionAvId: id }, esDetenido) }

  function destruirPar(id: string) {
    const entrada = pares.get(id)
    if (!entrada) return
    entrada.cerrado = true
    clearTimeout(entrada.temporizador)
    entrada.limpiar?.()
    try { entrada.peer.destroy() } catch { /* ya estaba destruido */ }
    pares.delete(id)
  }
  function cerrarSesionLocal() {
    generacion += 1
    altaEnCurso = false
    publicandoMedios = false
    mediosSinConfirmar = false
    clearTimeout(reintentoMedios)
    reintentoMedios = undefined
    clearTimeout(temporizadorReconstruccion)
    for (const id of [...pares.keys()]) destruirPar(id)
    colas.clear()
    salida = []
    vuelo = { n: 0 }
    conexionAvId = null; ice = null; snapshot = null; revision = -1; snapshotTemprano = null
  }

  function marcarFallido(entrada: EntradaPar) {
    if (entrada.cerrado || entrada.estado === 'fallido') return
    entrada.estado = 'fallido'
    entrada.flujo = null
    clearTimeout(entrada.temporizador)
    try { entrada.peer.destroy() } catch { /* ya estaba destruido */ }
    emitir()
  }

  function recuperarPar(entrada: EntradaPar) {
    if (entrada.cerrado || entrada.estado === 'fallido' || destruido || !deseado) return
    marcarFallido(entrada)
    solicitarReconstruccion(M.reconectando)
  }

  // El servidor consume la secuencia al reenviar y no admite una segunda oferta ni renegociación por par: ante un fallo de
  // entrega se destruyen los pares y se reconstruye TODA la sesión (av:detener + av:iniciar), una sola vez por acción de la persona.
  function solicitarReconstruccion(texto: string, c?: CodigoAv) {
    if (destruido || !deseado) return
    const id = conexionAvId
    cerrarSesionLocal()
    if (id) detenerRemoto(id)
    if (reconstruccionHecha) { poner('error', texto, c); return }
    reconstruccionHecha = true
    poner('conectando', texto)
    // Escalonado: si los dos extremos fallan a la vez no deben reintentar al mismo tiempo.
    temporizadorReconstruccion = setTimeout(() => { void iniciar() }, retardoReconstruccion())
  }

  function falloEntrega(entrada: EntradaPar, fallo: Fallo) {
    if (entrada.cerrado || destruido) return
    const c = fallo.codigo
    if (c && CODIGOS_TERMINALES.includes(c)) {
      const id = conexionAvId
      cerrarSesionLocal()
      if (id) detenerRemoto(id)
      poner('error', fallo.error, c)
    } else if (c === 'DESTINO_NO_DISPONIBLE' || c === 'SENAL_INVALIDA' || c === 'LIMITE_EXCEDIDO') {
      // La otra persona se fue (el siguiente snapshot retira el par) o la solicitud no es válida: no se reintenta.
      marcarFallido(entrada)
    } else solicitarReconstruccion(M.entrega, c)
  }

  function bombear() {
    while (vuelo.n < MAX_EN_VUELO && salida.length) {
      const item = salida.shift()!
      if (item.gen !== generacion || item.entrada.cerrado || item.entrada.estado === 'fallido' || !conexionAvId) continue
      enviarUno(item, conexionAvId)
    }
  }
  function enviarUno({ entrada, senal, gen }: Salida, yo: string) {
    const miVuelo = vuelo
    miVuelo.n += 1
    entrada.secuencia += 1 // se consume al emitir: nunca se reutiliza, aunque la entrega falle
    void pedir('av:senal', { salaId, conexionAvId: yo, destinoAvId: entrada.remotoAvId, parId: entrada.parId, secuencia: entrada.secuencia, senal }, esConfirmacionSenal)
      .then(resultado => {
        miVuelo.n -= 1
        if (gen !== generacion) return
        if (!resultado.ok) falloEntrega(entrada, resultado)
        bombear()
      })
  }
  function enviarSenalPar(entrada: EntradaPar, dato: unknown) {
    if (entrada.cerrado || entrada.estado === 'fallido') return
    const senal = normalizarSenalSaliente(dato)
    if (!senal) {
      const solicitud = dato as { renegotiate?: boolean; transceiverRequest?: unknown } | null
      if (entrada.estado === 'conectado' && (solicitud?.renegotiate || solicitud?.transceiverRequest)) recuperarPar(entrada)
      return
    }
    if (senal.type === 'offer') { if (!entrada.iniciador) return; if (entrada.ofertaEnviada) { if (entrada.estado === 'conectado') recuperarPar(entrada); return }; entrada.ofertaEnviada = true }
    if (senal.type === 'answer') { if (entrada.iniciador || entrada.respuestaEnviada) return; entrada.respuestaEnviada = true }
    salida.push({ entrada, senal, gen: generacion })
    bombear()
  }

  function aplicarSenal(entrada: EntradaPar, dato: RecibirSenal) {
    if (entrada.cerrado || entrada.estado === 'fallido') return
    if (dato.origenAvId !== entrada.remotoAvId || dato.destinoAvId !== conexionAvId || dato.secuencia <= entrada.ultimaEntrante) return
    entrada.ultimaEntrante = dato.secuencia
    try { entrada.peer.signal(dato.senal) } catch { recuperarPar(entrada) }
  }

  function crearPar(par: ParAv) {
    if (!ice || !conexionAvId) return
    let peer: PeerAv
    try {
      peer = crearPeer({ initiator: par.iniciadorAvId === conexionAvId, stream: deseado?.flujo ?? undefined, config: { iceServers: ice.iceServers } })
    } catch {
      const id = conexionAvId
      cerrarSesionLocal()
      detenerRemoto(id)
      poner('error', M.sinWebrtc)
      return
    }
    const entrada: EntradaPar = {
      parId: par.parId, remotoAvId: par.remotoAvId, iniciador: par.iniciadorAvId === conexionAvId, peer, estado: 'negociando', flujo: null,
      secuencia: 0, ultimaEntrante: 0, ofertaEnviada: false, respuestaEnviada: false, cerrado: false,
      temporizador: setTimeout(() => { if (entrada.estado === 'negociando') recuperarPar(entrada) }, esperaNegociacionMs),
    }
    pares.set(par.parId, entrada)
    peer.on('signal', (dato: unknown) => enviarSenalPar(entrada, dato))
    peer.on('connect', () => {
      if (entrada.cerrado || entrada.estado === 'fallido') return
      entrada.estado = 'conectado'
      clearTimeout(entrada.temporizador)
      emitir()
    })
    peer.on('stream', (flujo: MediaStream) => {
      if (entrada.cerrado) return
      entrada.flujo = flujo
      const cambio = () => emitir()
      flujo.addEventListener('addtrack', cambio)
      flujo.addEventListener('removetrack', cambio)
      entrada.limpiar = () => { flujo.removeEventListener('addtrack', cambio); flujo.removeEventListener('removetrack', cambio) }
      emitir()
    })
    peer.on('error', () => recuperarPar(entrada))
    peer.on('close', () => recuperarPar(entrada))
    // Señales que llegaron antes de que existiera el par: primero el SDP y después los candidatos.
    const pendientes = colas.get(par.parId)
    colas.delete(par.parId)
    pendientes?.sort((a, b) => Number(b.senal.type !== 'candidate') - Number(a.senal.type !== 'candidate'))
      .forEach(dato => aplicarSenal(entrada, dato))
  }

  // Un snapshot solo se acepta si es de ESTA participación (paraAvId) y su revisión no retrocede.
  function aplicarSnapshot(nuevo: EstadoSalaAv) {
    if (nuevo.paraAvId !== conexionAvId || nuevo.salaId !== salaId || nuevo.revision < revision) return
    revision = nuevo.revision
    snapshot = nuevo
    const publicados = nuevo.participantes.find(p => p.conexionAvId === conexionAvId)?.medios
    if (deseado && mismosMedios(publicados, deseado.medios)) mediosSinConfirmar = false
    const vigentes = new Set(nuevo.pares.map(p => p.parId))
    for (const id of [...pares.keys()]) if (!vigentes.has(id)) destruirPar(id)
    for (const par of nuevo.pares) if (!pares.has(par.parId) && conexionAvId) crearPar(par)
    emitir()
  }

  async function iniciar() {
    if (altaEnCurso || conexionAvId || !deseado || !salaLista || destruido || !socket.connected) return
    altaEnCurso = true
    const gen = generacion
    const enviados = deseado.medios
    poner('conectando')
    const resultado = await pedir<InicioAv>('av:iniciar', { salaId, medios: deseado.medios }, esInicioAv, esperaAltaMs)
    if (gen !== generacion || destruido) {
      // Se canceló mientras el servidor respondía: si el alta existió y nadie la usa, se da de baja.
      if (resultado.ok && !altaEnCurso && conexionAvId !== resultado.data.conexionAvId) detenerRemoto(resultado.data.conexionAvId)
      return
    }
    altaEnCurso = false
    if (!resultado.ok) {
      if (resultado.codigo === 'CONEXION_OBSOLETA') solicitarReconstruccion(resultado.error, resultado.codigo)
      else poner('error', resultado.error, resultado.codigo)
      return
    }
    const { data } = resultado
    if (data.estado.paraAvId !== data.conexionAvId) { poner('error', M.respuestaInvalida); detenerRemoto(data.conexionAvId); return }
    conexionAvId = data.conexionAvId
    ice = data.ice
    revision = -1
    aplicarSnapshot(data.estado)
    // El servidor publica el snapshot ANTES de contestar el alta: si llegó, se concilia ahora (solo cuenta si no retrocede).
    const temprano = snapshotTemprano
    snapshotTemprano = null
    if (temprano) aplicarSnapshot(temprano)
    if (conexionAvId) poner('activo')
    if (deseado && !mismosMedios(enviados, deseado.medios)) void declarar()
  }

  const alEstado = (dato: unknown) => {
    if (!esEstadoSalaAv(dato) || dato.salaId !== salaId) return
    if (conexionAvId) aplicarSnapshot(dato)
    else if (altaEnCurso) snapshotTemprano = dato // todavía no hay acuse; sin alta en curso es de una generación anterior y se descarta
  }
  const confirmar = (ack: unknown) => { if (typeof ack === 'function') ack({ recibida: true }) }
  const alSenal = (dato: unknown, ack: unknown) => {
    if (!esRecibirSenal(dato) || dato.salaId !== salaId) return
    if (conexionAvId && dato.destinoAvId !== conexionAvId) return // otra generación: no se confirma
    const entrada = pares.get(dato.parId)
    if (entrada) {
      if (entrada.remotoAvId !== dato.origenAvId || entrada.cerrado || entrada.estado === 'fallido') return
      confirmar(ack) // confirma recepción; no significa que la negociación o la conexión hayan terminado
      aplicarSenal(entrada, dato)
      return
    }
    if (!conexionAvId && !altaEnCurso) return
    const cola = colas.get(dato.parId) ?? []
    const total = [...colas.values()].reduce((suma, c) => suma + c.length, 0)
    if (cola.length >= MAX_COLA_PAR || total >= MAX_COLA_TOTAL) return // cola llena: sin acuse, el emisor lo verá como entrega no confirmada
    colas.set(dato.parId, [...cola, dato])
    confirmar(ack)
  }
  const alFinalizado = (dato: unknown) => {
    if (!esAvFinalizado(dato) || dato.salaId !== salaId || dato.conexionAvId !== conexionAvId) return
    cerrarSesionLocal()
    if (dato.motivo === 'sala-eliminada') { deseado = null; poner('apagado', M.salaEliminada) } else poner('error', M.expirada, 'SESION_EXPIRADA')
  }
  socket.on('av:estado-sala', alEstado)
  socket.on('av:senal', alSenal)
  socket.on('av:finalizado', alFinalizado)

  function cerrarYReiniciar() {
    const id = conexionAvId
    cerrarSesionLocal()
    if (id) detenerRemoto(id)
    poner('conectando')
    void iniciar()
  }

  return {
    unirse(flujo, medios) {
      if (destruido) return
      deseado = { flujo, medios }
      reconstruccionHecha = false
      if (conexionAvId) return
      poner('conectando')
      void iniciar()
    },
    salir() {
      deseado = null
      const id = conexionAvId
      cerrarSesionLocal()
      if (id) detenerRemoto(id)
      poner('apagado')
    },
    declararMedios(medios) {
      if (deseado) deseado.medios = medios
      void declarar()
    },
    reintentarMedios() { void declarar() },
    reemplazarPista(anterior, nueva) {
      const flujo = deseado?.flujo
      if (!flujo) return false
      let completo = true
      for (const entrada of pares.values()) {
        if (entrada.cerrado || entrada.estado === 'fallido') continue
        try { entrada.peer.replaceTrack(anterior, nueva, flujo) } catch { completo = false }
      }
      return completo
    },
    async reemplazarVideo(anterior, nueva) {
      const flujo = deseado?.flujo
      if (!flujo || !conexionAvId || !socket.connected) return false
      const gen = generacion
      const cambios = [...pares.values()].filter(entrada => !entrada.cerrado && entrada.estado !== 'fallido')
        .map(async entrada => {
          try {
            if (entrada.peer.reemplazarVideo) await entrada.peer.reemplazarVideo(anterior, nueva, flujo)
            else entrada.peer.replaceTrack(anterior, nueva, flujo)
            return true
          } catch {
            return entrada.cerrado || entrada.estado === 'fallido'
          }
        })
      return (await Promise.all(cambios)).every(Boolean) && gen === generacion
    },
    reintentar() {
      if (destruido || !deseado) return
      reconstruccionHecha = false
      cerrarYReiniciar()
    },
    alSalaConfirmada() {
      salaLista = true
      void iniciar()
    },
    alPerderConexion() {
      salaLista = false
      // La participación audiovisual no se restaura al reconectar: se vuelve a pedir el alta cuando la sala se confirme otra vez.
      const habiaSesion = !!conexionAvId || altaEnCurso
      cerrarSesionLocal()
      if (deseado && habiaSesion) poner('conectando', M.reconectando)
    },
    destruir() {
      if (destruido) return
      const id = conexionAvId
      destruido = true
      deseado = null
      cerrarSesionLocal()
      if (id) detenerRemoto(id)
      socket.off('av:estado-sala', alEstado)
      socket.off('av:senal', alSenal)
      socket.off('av:finalizado', alFinalizado)
    },
  }
}
