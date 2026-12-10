// US-12: captura de cámara y micrófono por separado. El navegador pide permiso aquí; el resultado dice qué se pudo capturar y por qué no.
export type Dispositivo = 'camara' | 'microfono'
export type ProblemaMedio = 'permiso' | 'sin-dispositivo' | 'ocupado' | 'no-soportado' | 'error'
export type ProblemasMedios = { camara?: ProblemaMedio; microfono?: ProblemaMedio }
export type ResultadoCaptura = { pista: MediaStreamTrack } | { problema: ProblemaMedio }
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

// Captura solo la cámara o solo el micrófono: se enciende uno sin tocar el otro.
export async function capturarDispositivo(
  tipo: Dispositivo,
  dispositivos: Dispositivos | undefined = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
): Promise<ResultadoCaptura> {
  // Sin contexto seguro (HTTPS o localhost) el navegador no expone mediaDevices.
  if (!dispositivos?.getUserMedia) return { problema: 'no-soportado' }
  try {
    const flujo = await dispositivos.getUserMedia(tipo === 'camara' ? { video: VIDEO } : { audio: true })
    const pista = (tipo === 'camara' ? flujo.getVideoTracks() : flujo.getAudioTracks())[0]
    if (pista) return { pista }
    flujo.getTracks().forEach(p => p.stop())
    return { problema: 'error' }
  } catch (error) {
    return { problema: clasificar(error) }
  }
}

// Pistas «vacías» (video negro y audio en silencio) que ocupan el lugar de la cámara y el micrófono cuando están apagados.
// El servidor solo admite una oferta y una respuesta por par (no hay renegociación): si el emisor existe desde el principio,
// encender o apagar un dispositivo es solo cambiar su pista (replaceTrack), sin reconectar a nadie.
export type PistasMarcador = { camara: MediaStreamTrack | null; microfono: MediaStreamTrack | null; liberar: () => void }

function videoNegro(): MediaStreamTrack {
  const lienzo = document.createElement('canvas')
  lienzo.width = 160
  lienzo.height = 120
  const contexto = lienzo.getContext('2d')
  if (contexto) { contexto.fillStyle = '#000'; contexto.fillRect(0, 0, lienzo.width, lienzo.height) }
  const pista = lienzo.captureStream(1).getVideoTracks()[0]
  if (!pista) throw new Error('No se pudo crear la pista de video vacía.')
  return pista
}
function audioSilencioso(): { pista: MediaStreamTrack; cerrar: () => void } {
  const contexto = new AudioContext()
  const pista = contexto.createMediaStreamDestination().stream.getAudioTracks()[0]
  if (!pista) { void contexto.close(); throw new Error('No se pudo crear la pista de audio vacía.') }
  return { pista, cerrar: () => { void contexto.close() } }
}

// Si el navegador no puede crear una pista vacía, ese dispositivo queda en null y encenderlo reconstruye la sesión.
export function crearPistasMarcador(crearVideo: () => MediaStreamTrack = videoNegro, crearAudio: () => { pista: MediaStreamTrack; cerrar: () => void } = audioSilencioso): PistasMarcador {
  let camara: MediaStreamTrack | null = null
  let microfono: MediaStreamTrack | null = null
  let cerrar = () => undefined as void
  try { camara = crearVideo() } catch { camara = null }
  try { const audio = crearAudio(); microfono = audio.pista; cerrar = audio.cerrar } catch { microfono = null }
  return { camara, microfono, liberar: () => { camara?.stop(); microfono?.stop(); cerrar() } }
}

const CAUSA: Record<ProblemaMedio, string> = {
  permiso: 'el navegador no tiene permiso',
  'sin-dispositivo': 'no encontramos el dispositivo',
  ocupado: 'otra aplicación lo está usando',
  'no-soportado': 'este navegador no permite usarlo aquí (se necesita una conexión segura)',
  error: 'ocurrió un error inesperado',
}

// Mensaje para la persona: qué falló, cómo arreglarlo y que la sala sigue disponible.
export function textoProblemasMedios({ camara, microfono }: ProblemasMedios): string {
  if (!camara && !microfono) return ''
  const partes = [camara && `Cámara: ${CAUSA[camara]}.`, microfono && `Micrófono: ${CAUSA[microfono]}.`].filter(Boolean).join(' ')
  const ayuda = camara === 'permiso' || microfono === 'permiso'
    ? ' Para habilitarlo, abre el candado junto a la dirección de la página, permite el acceso y vuelve a activarlo.' : ''
  return `${partes}${ayuda} Sigues en la sala: puedes ver a los demás y usar el chat.`
}

export type ResultadoPantalla = { pista: MediaStreamTrack } | { cancelada: true } | { error: string }

export function admitePantalla() {
  return typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function'
}

export async function capturarPantalla(
  dispositivos = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices,
): Promise<ResultadoPantalla> {
  if (!dispositivos?.getDisplayMedia) return { error: 'Este navegador no permite iniciar una captura de pantalla.' }
  try {
    const flujo = await dispositivos.getDisplayMedia({ video: true, audio: false })
    const pista = flujo.getVideoTracks().find(track => track.readyState === 'live')
    for (const track of flujo.getTracks()) if (track !== pista) track.stop()
    return pista ? { pista } : { error: 'El navegador no devolvió una pista de pantalla activa.' }
  } catch (error) {
    const nombre = (error as { name?: string } | null)?.name
    // NotAllowedError también es el resultado de cerrar el selector. El navegador no distingue las dos causas.
    if (nombre === 'NotAllowedError' || nombre === 'AbortError') return { cancelada: true }
    if (nombre === 'SecurityError') return { error: 'Tu navegador o tu sistema bloqueó la captura de pantalla. Revisa los permisos e inténtalo de nuevo.' }
    if (nombre === 'NotReadableError') return { error: 'El navegador no pudo leer la pantalla elegida. Prueba con otra ventana o revisa los permisos del sistema.' }
    return { error: 'Ocurrió un problema al capturar la pantalla. Inténtalo de nuevo.' }
  }
}
