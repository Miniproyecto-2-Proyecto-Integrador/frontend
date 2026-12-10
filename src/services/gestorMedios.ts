import type { EstadoDispositivo, Medios } from '../types/av'
import { capturarDispositivo, textoProblemasMedios } from './medios'
import type { Dispositivo, PistasMarcador, ResultadoCaptura } from './medios'
import type { ControladorAv } from './realtime/audioVideo'

// US-12: cámara y micrófono como dos opciones independientes. Encender o apagar uno no toca el otro ni deja de recibir a los demás.
// Los pares reciben un flujo fijo («envio») cuyas pistas se cambian con replaceTrack: apagado = pista vacía (marcador),
// encendido = pista real. Es independiente de React; el hook useAudioVideo solo muestra su estado.
export type EstadoLocal = {
  medios: Medios
  flujoLocal: MediaStream | null // solo pistas reales: es la vista previa propia
  capturando: Record<Dispositivo, boolean>
  aviso: string
  anuncio: string
}
export const MEDIOS_INACTIVOS: Medios = { camara: 'inactivo', microfono: 'inactivo' }
export const ESTADO_LOCAL_INICIAL: EstadoLocal = { medios: MEDIOS_INACTIVOS, flujoLocal: null, capturando: { camara: false, microfono: false }, aviso: '', anuncio: '' }

type FlujoEnvio = Pick<MediaStream, 'addTrack' | 'removeTrack'>
type Pistas = Record<Dispositivo, MediaStreamTrack | null>
const TIPOS: Dispositivo[] = ['camara', 'microfono']
const SUJETO: Record<Dispositivo, string> = { camara: 'La cámara', microfono: 'El micrófono' }
const ANUNCIO = { camara: { encendido: 'Cámara activada.', apagado: 'Cámara apagada.' }, microfono: { encendido: 'Micrófono activado.', apagado: 'Micrófono silenciado.' } }

export type GestorMedios = {
  alternar(tipo: Dispositivo): Promise<void>
  avisar(texto: string): void
  mediosActuales(): Medios
  cancelarCapturas(): void
  liberar(): void
  destruir(): void
}

export function crearGestorMedios({ controlador, envio, marcador, alCambiar, capturar = capturarDispositivo, crearFlujo = pistas => new MediaStream(pistas) }: {
  controlador: Pick<ControladorAv, 'reemplazarPista' | 'reintentar' | 'declararMedios'>
  envio: FlujoEnvio
  marcador: Pick<PistasMarcador, Dispositivo>
  alCambiar: (estado: EstadoLocal) => void
  capturar?: (tipo: Dispositivo) => Promise<ResultadoCaptura>
  crearFlujo?: (pistas: MediaStreamTrack[]) => MediaStream
}): GestorMedios {
  let estado = ESTADO_LOCAL_INICIAL
  let destruido = false
  let generacionCaptura = 0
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
  function cambiarPista(tipo: Dispositivo, nueva: MediaStreamTrack | null) {
    const anterior = enEnvio[tipo]
    if (anterior) envio.removeTrack(anterior)
    if (nueva) envio.addTrack(nueva)
    enEnvio[tipo] = nueva
    if (!anterior || !nueva || !controlador.reemplazarPista(anterior, nueva)) controlador.reintentar()
  }
  function apagar(tipo: Dispositivo, valor: EstadoDispositivo) {
    const real = reales[tipo]
    if (!real) return
    reales[tipo] = null
    cambiarPista(tipo, marcador[tipo]) // primero se cambia la pista en los pares y después se apaga el dispositivo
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

  function cancelarCapturas() {
    generacionCaptura += 1
    if (estado.capturando.camara || estado.capturando.microfono) {
      poner({ capturando: { camara: false, microfono: false } })
    }
  }

  return {
    async alternar(tipo) {
      if (destruido || estado.capturando[tipo]) return
      const generacion = generacionCaptura
      poner({ aviso: '', anuncio: '', capturando: { ...estado.capturando, [tipo]: true } })
      try {
        if (reales[tipo]) { apagar(tipo, 'inactivo'); poner({ anuncio: ANUNCIO[tipo].apagado }) } else await encender(tipo, generacion)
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
      for (const tipo of TIPOS) { reales[tipo]?.stop(); reales[tipo] = null }
    },
  }
}
