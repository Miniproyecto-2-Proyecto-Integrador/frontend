import type { EstadoDispositivo, Medios } from '../types/av'
import { capturarDispositivo, capturarPantalla, textoProblemasMedios } from './medios'
import type { Dispositivo, PistasMarcador, ResultadoCaptura, ResultadoPantalla } from './medios'
import type { ControladorAv } from './realtime/audioVideo'

// US-12: cámara y micrófono como dos opciones independientes. Encender o apagar uno no toca el otro ni deja de recibir a los demás.
// Los pares reciben un flujo fijo («envio») cuyas pistas se cambian con replaceTrack: apagado = pista vacía (marcador),
// encendido = pista real. Es independiente de React; el hook useAudioVideo solo muestra su estado.
export type EstadoPantalla = {
  fase: 'inactiva' | 'eligiendo' | 'conectando' | 'activa' | 'deteniendo' | 'cancelada' | 'error' | 'error-restauracion'
  flujo: MediaStream | null
  aviso: string
}
const PANTALLA_INICIAL: EstadoPantalla = { fase: 'inactiva', flujo: null, aviso: '' }

export type EstadoLocal = {
  pantalla: EstadoPantalla
  medios: Medios
  flujoLocal: MediaStream | null // solo pistas reales: es la vista previa propia
  capturando: Record<Dispositivo, boolean>
  aviso: string
  anuncio: string
}
export const MEDIOS_INACTIVOS: Medios = { camara: 'inactivo', microfono: 'inactivo' }
export const ESTADO_LOCAL_INICIAL: EstadoLocal = { pantalla: PANTALLA_INICIAL, medios: MEDIOS_INACTIVOS, flujoLocal: null, capturando: { camara: false, microfono: false }, aviso: '', anuncio: '' }

type FlujoEnvio = Pick<MediaStream, 'addTrack' | 'removeTrack'>
type Pistas = Record<Dispositivo, MediaStreamTrack | null>
const TIPOS: Dispositivo[] = ['camara', 'microfono']
const SUJETO: Record<Dispositivo, string> = { camara: 'La cámara', microfono: 'El micrófono' }
const ANUNCIO = { camara: { encendido: 'Cámara activada.', apagado: 'Cámara apagada.' }, microfono: { encendido: 'Micrófono activado.', apagado: 'Micrófono silenciado.' } }

export type GestorMedios = {
  alternar(tipo: Dispositivo): Promise<void>
  iniciarPantalla(): Promise<void>
  detenerPantalla(): Promise<void>
  limpiarPantalla(): void
  puedeCompartir(): boolean
  avisar(texto: string): void
  mediosActuales(): Medios
  cancelarCapturas(): void
  liberar(): void
  destruir(): void
}

export function crearGestorMedios({ controlador, envio, marcador, alCambiar, capturar = capturarDispositivo, capturarDisplay = capturarPantalla, crearFlujo = pistas => new MediaStream(pistas) }: {
  controlador: Pick<ControladorAv, 'reemplazarPista' | 'reintentar' | 'declararMedios' | 'reemplazarVideo'>
  envio: FlujoEnvio
  marcador: Pick<PistasMarcador, Dispositivo>
  alCambiar: (estado: EstadoLocal) => void
  capturar?: (tipo: Dispositivo) => Promise<ResultadoCaptura>
  capturarDisplay?: () => Promise<ResultadoPantalla>
  crearFlujo?: (pistas: MediaStreamTrack[]) => MediaStream
}): GestorMedios {
  let estado = ESTADO_LOCAL_INICIAL
  let destruido = false
  let generacionCaptura = 0
  let generacionPantalla = 0
  let pistaPantalla: MediaStreamTrack | null = null
  let sustitucion: Promise<boolean> | null = null
  const reales: Pistas = { camara: null, microfono: null }
  const enEnvio: Pistas = { camara: marcador.camara, microfono: marcador.microfono }

  const poner = (cambio: Partial<EstadoLocal>) => {
    estado = { ...estado, ...cambio }
    if (!destruido) alCambiar(estado)
  }
  const publicarLocal = () => {
    const pistas = TIPOS.map(t => reales[t]).filter((p): p is MediaStreamTrack => !!p)
    poner({ flujoLocal: pistas.length ? crearFlujo(pistas) : null })
  }
  const declarar = (tipo: Dispositivo, valor: EstadoDispositivo) => {
    const medios = { ...estado.medios, [tipo]: valor }
    poner({ medios })
    controlador.declararMedios(medios)
  }

  // Cambia la pista que viaja por un dispositivo. Si no había emisor (el navegador no pudo crear el marcador) o el cambio
  // falla en algún par, se reconstruye la sesión con las pistas actuales del flujo.
  function prepararPista(tipo: Dispositivo, nueva: MediaStreamTrack | null) {
    const anterior = enEnvio[tipo]
    if (anterior === nueva) return anterior
    if (anterior) envio.removeTrack(anterior)
    if (nueva) envio.addTrack(nueva)
    enEnvio[tipo] = nueva
    return anterior
  }
  function cambiarPista(tipo: Dispositivo, nueva: MediaStreamTrack | null) {
    const anterior = prepararPista(tipo, nueva)
    if (!anterior || !nueva || !controlador.reemplazarPista(anterior, nueva)) controlador.reintentar()
  }
  function apagar(tipo: Dispositivo, valor: EstadoDispositivo) {
    const real = reales[tipo]
    if (!real) return
    reales[tipo] = null
    if (tipo !== 'camara' || !pistaPantalla) cambiarPista(tipo, marcador[tipo]) // primero se cambia la pista en los pares y después se apaga el dispositivo
    real.stop()
    publicarLocal()
    declarar(tipo, valor)
  }
  async function encender(tipo: Dispositivo, generacion: number) {
    const resultado = await capturar(tipo)
    if (destruido || generacion !== generacionCaptura) {
      if ('pista' in resultado) resultado.pista.stop()
      return
    }
    if (!('pista' in resultado)) {
      declarar(tipo, 'no-disponible')
      poner({ aviso: textoProblemasMedios({ [tipo]: resultado.problema }) })
      return
    }
    const pista = resultado.pista
    reales[tipo] = pista
    // Una pista que termina sola (se desconectó el dispositivo) se declara como no disponible y vuelve al marcador.
    pista.addEventListener('ended', () => {
      if (destruido || reales[tipo] !== pista) return
      apagar(tipo, 'no-disponible')
      poner({ anuncio: '', aviso: `${SUJETO[tipo]} dejó de estar disponible. Sigues en la sala: puedes ver a los demás y usar el chat.` })
    })
    cambiarPista(tipo, pista)
    publicarLocal()
    declarar(tipo, 'activo')
    poner({ anuncio: ANUNCIO[tipo].encendido })
  }

  const camaraOMarcador = () => reales.camara ?? marcador.camara
  const ponerPantalla = (fase: EstadoPantalla['fase'], aviso = '', flujo: MediaStream | null = null) =>
    poner({ pantalla: { fase, aviso, flujo } })
  function declararPantalla(presentando: boolean) {
    const medios = { camara: estado.medios.camara, microfono: estado.medios.microfono, ...(presentando && { presentando }) }
    poner({ medios })
    controlador.declararMedios(medios)
  }

  // Al perder la sesión, se actualiza el flujo antes de que pueda nacer un par nuevo.
  function limpiarPantalla() {
    generacionPantalla += 1
    sustitucion = null
    if (pistaPantalla) {
      pistaPantalla.stop()
      pistaPantalla = null
      prepararPista('camara', camaraOMarcador())
    }
    if (estado.medios.presentando) declararPantalla(false)
    if (estado.pantalla.fase !== 'inactiva') ponerPantalla('inactiva')
  }

  async function detenerPantalla() {
    const pista = pistaPantalla
    if (!pista || estado.pantalla.fase === 'deteniendo') return
    const gen = ++generacionPantalla
    ponerPantalla('deteniendo')
    pista.stop()
    prepararPista('camara', camaraOMarcador())
    // Espera una sustitución en vuelo antes de restaurar el emisor.
    await sustitucion
    if (gen !== generacionPantalla || destruido) return
    let restaurada: boolean
    let destino: MediaStreamTrack | null
    let anterior = pista
    do {
      destino = camaraOMarcador()
      prepararPista('camara', destino)
      restaurada = !!destino && await controlador.reemplazarVideo(anterior, destino)
      if (destino && restaurada) anterior = destino
      if (gen !== generacionPantalla || destruido) return
      // La cámara puede desconectarse mientras el navegador acepta la restauración.
    } while (destino !== camaraOMarcador())
    pistaPantalla = null
    sustitucion = null
    if (estado.medios.presentando) declararPantalla(false)
    if (restaurada) ponerPantalla('inactiva')
    else ponerPantalla('error-restauracion', 'La pantalla dejó de compartirse. No pudimos restaurar el video en todos los participantes. Puedes reintentar la conexión de audio y video.')
  }

  async function iniciarPantalla() {
    if (destruido || !marcador.camara || pistaPantalla || estado.pantalla.fase === 'eligiendo' || estado.capturando.camara) return
    const gen = ++generacionPantalla
    ponerPantalla('eligiendo')
    const resultado = await capturarDisplay()
    if (destruido || gen !== generacionPantalla) {
      if ('pista' in resultado) resultado.pista.stop()
      return
    }
    if ('cancelada' in resultado) { ponerPantalla('cancelada'); return }
    if ('error' in resultado) { ponerPantalla('error', resultado.error); return }

    const pista = resultado.pista
    if (pista.readyState === 'ended') { ponerPantalla('cancelada'); return }
    pistaPantalla = pista
    pista.addEventListener('ended', () => {
      if (pistaPantalla === pista) void detenerPantalla()
    }, { once: true })
    const anterior = prepararPista('camara', pista)
    ponerPantalla('conectando')
    sustitucion = anterior ? controlador.reemplazarVideo(anterior, pista) : Promise.resolve(false)
    const aplicada = await sustitucion
    if (destruido || gen !== generacionPantalla) return
    if (!aplicada) {
      const restauracion = detenerPantalla()
      const genRestauracion = generacionPantalla
      await restauracion
      if (!destruido && genRestauracion === generacionPantalla && estado.pantalla.fase !== 'error-restauracion') {
        ponerPantalla('error', 'No se pudo enviar la pantalla. Sigues en la sala y puedes intentarlo de nuevo.')
      }
      return
    }
    declararPantalla(true)
    ponerPantalla('activa', '', crearFlujo([pista]))
  }

  function cancelarCapturas() {
    generacionCaptura += 1
    if (estado.capturando.camara || estado.capturando.microfono) {
      poner({ capturando: { camara: false, microfono: false } })
    }
  }

  return {
    iniciarPantalla,
    detenerPantalla,
    limpiarPantalla,
    puedeCompartir: () => !!marcador.camara,
    async alternar(tipo) {
      if (destruido || estado.capturando[tipo]) return
      if (tipo === 'camara' && (pistaPantalla || estado.pantalla.fase === 'eligiendo')) return
      const generacion = generacionCaptura
      poner({ aviso: '', anuncio: '', capturando: { ...estado.capturando, [tipo]: true } })
      try {
        if (tipo === 'microfono' && reales.microfono) {
          // Conserva la captura autorizada y silencia la pista en WebRTC. Así no se cierra
          // el dispositivo ni se sustituye la pista de audio remota en cada alternancia.
          const activo = reales.microfono.enabled === false
          reales.microfono.enabled = activo
          declarar('microfono', activo ? 'activo' : 'inactivo')
          poner({ anuncio: activo ? ANUNCIO.microfono.encendido : ANUNCIO.microfono.apagado })
        } else if (reales[tipo]) { apagar(tipo, 'inactivo'); poner({ anuncio: ANUNCIO[tipo].apagado }) } else await encender(tipo, generacion)
      } finally {
        if (!destruido && generacion === generacionCaptura) {
          poner({ capturando: { ...estado.capturando, [tipo]: false } })
        }
      }
    },
    avisar: texto => poner({ aviso: texto }),
    mediosActuales: () => estado.medios,
    // Sin sesión audiovisual no hay motivo para tener dispositivos encendidos: se apagan y los pares futuros parten con marcadores.
    cancelarCapturas,
    liberar() {
      limpiarPantalla()
      cancelarCapturas()
      for (const tipo of TIPOS) {
        const real = reales[tipo]
        if (!real) continue
        reales[tipo] = null
        real.stop()
        envio.removeTrack(real)
        if (marcador[tipo]) envio.addTrack(marcador[tipo])
        enEnvio[tipo] = marcador[tipo]
      }
      poner({ medios: MEDIOS_INACTIVOS, flujoLocal: null, anuncio: '' })
      controlador.declararMedios(MEDIOS_INACTIVOS)
    },
    destruir() {
      destruido = true
      limpiarPantalla()
      for (const tipo of TIPOS) { reales[tipo]?.stop(); reales[tipo] = null }
    },
  }
}
