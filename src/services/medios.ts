import type { Medios } from '../types/av'

// US-12: captura de cámara y micrófono. El navegador pide permiso aquí; el resultado dice qué se pudo capturar y por qué no.
export type ProblemaMedio = 'permiso' | 'sin-dispositivo' | 'ocupado' | 'no-soportado' | 'error'
export type ProblemasMedios = { camara?: ProblemaMedio; microfono?: ProblemaMedio }
export type ResultadoCaptura = { flujo: MediaStream | null; medios: Medios; problemas: ProblemasMedios }
type Dispositivos = Pick<MediaDevices, 'getUserMedia'>

// Resolución moderada: en la malla P2P cada participante sube su video a todos los demás.
const VIDEO = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24 } }

function clasificar(error: unknown): ProblemaMedio {
  const nombre = (error as { name?: string } | null)?.name
  if (nombre === 'NotAllowedError' || nombre === 'SecurityError') return 'permiso'
  if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') return 'sin-dispositivo'
  if (nombre === 'NotReadableError' || nombre === 'AbortError') return 'ocupado'
  return 'error'
}

async function pedir(dispositivos: Dispositivos, restricciones: MediaStreamConstraints): Promise<MediaStream | ProblemaMedio> {
  try { return await dispositivos.getUserMedia(restricciones) } catch (error) { return clasificar(error) }
}

export function detenerFlujo(flujo: MediaStream | null) {
  flujo?.getTracks().forEach(pista => pista.stop())
}

export async function capturarMedios(
  dispositivos: Dispositivos | undefined = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
  crearFlujo: (pistas: MediaStreamTrack[]) => MediaStream = pistas => new MediaStream(pistas),
): Promise<ResultadoCaptura> {
  // Sin contexto seguro (HTTPS o localhost) el navegador no expone mediaDevices.
  if (!dispositivos?.getUserMedia) {
    return { flujo: null, medios: { camara: 'no-disponible', microfono: 'no-disponible' }, problemas: { camara: 'no-soportado', microfono: 'no-soportado' } }
  }
  const junto = await pedir(dispositivos, { audio: true, video: VIDEO })
  if (typeof junto !== 'string') return { flujo: junto, medios: { camara: 'activo', microfono: 'activo' }, problemas: {} }
  // Con el permiso denegado no se vuelve a preguntar. Si falta un dispositivo, se prueba cada uno por separado.
  if (junto === 'permiso' || junto === 'no-soportado') return { flujo: null, medios: { camara: 'no-disponible', microfono: 'no-disponible' }, problemas: { camara: junto, microfono: junto } }
  const [audio, video] = [await pedir(dispositivos, { audio: true }), await pedir(dispositivos, { video: VIDEO })]
  const pistas = [...(typeof audio === 'string' ? [] : audio.getAudioTracks()), ...(typeof video === 'string' ? [] : video.getVideoTracks())]
  return {
    flujo: pistas.length ? crearFlujo(pistas) : null,
    medios: { camara: typeof video === 'string' ? 'no-disponible' : 'activo', microfono: typeof audio === 'string' ? 'no-disponible' : 'activo' },
    problemas: { ...(typeof video === 'string' && { camara: video }), ...(typeof audio === 'string' && { microfono: audio }) },
  }
}

const CAUSA: Record<ProblemaMedio, string> = {
  permiso: 'el navegador no tiene permiso',
  'sin-dispositivo': 'no encontramos el dispositivo',
  ocupado: 'otra aplicación lo está usando',
  'no-soportado': 'este navegador no permite usarlo aquí (se necesita una conexión segura)',
  error: 'ocurrió un error inesperado',
}

// Mensaje para la persona: qué falló, cómo arreglarlo y que el chat sigue disponible.
export function textoProblemasMedios({ camara, microfono }: ProblemasMedios): string {
  if (!camara && !microfono) return ''
  const partes = [
    camara && `Cámara: ${CAUSA[camara]}.`, microfono && `Micrófono: ${CAUSA[microfono]}.`,
  ].filter(Boolean).join(' ')
  const ayuda = camara === 'permiso' || microfono === 'permiso'
    ? ' Para habilitarlos, abre el candado junto a la dirección de la página, permite la cámara y el micrófono y pulsa «Reintentar».' : ''
  return `${partes}${ayuda} Sigues en la sala y puedes usar el chat.`
}
