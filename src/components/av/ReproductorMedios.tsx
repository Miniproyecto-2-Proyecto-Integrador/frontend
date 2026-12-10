import { useEffect, useRef } from 'react'
import type { RegistrarBloqueoAudio } from '../../hooks/useAudioRemoto'

// La vista grande de pantalla es silenciada. Solo el reproductor del recuadro puede emitir audio remoto.
export function ReproductorMedios({ flujo, silenciado, mostrarVideo, espejo = false, contenidoCompleto = false, audioEsperado = true, registrarBloqueo }: {
  flujo: MediaStream; silenciado: boolean; mostrarVideo: boolean; espejo?: boolean; contenidoCompleto?: boolean
  audioEsperado?: boolean
  registrarBloqueo?: RegistrarBloqueoAudio
}) {
  const elemento = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = elemento.current
    if (!video) return
    video.srcObject = flujo
    return () => { video.srcObject = null }
  }, [flujo])

  useEffect(() => {
    const video = elemento.current
    if (!video) return
    let vigente = true
    function reproducir() {
      if (!video || !vigente) return
      video.muted = silenciado
      void video.play().then(() => {
        if (vigente) registrarBloqueo?.(video, null)
      }, (fallo: unknown) => {
        if (!vigente || silenciado || (fallo as { name?: string } | null)?.name !== 'NotAllowedError') return
        if (audioEsperado) registrarBloqueo?.(video, reproducir)
        // La imagen puede seguir disponible aun si el navegador exige un gesto para emitir audio.
        video.muted = true
        void video.play().catch(() => undefined)
      })
    }
    reproducir()
    return () => { vigente = false; registrarBloqueo?.(video, null) }
  }, [flujo, silenciado, audioEsperado, registrarBloqueo])

  return <video ref={elemento} autoPlay muted={silenciado} playsInline aria-hidden="true"
    className={mostrarVideo
      ? `absolute inset-0 size-full ${contenidoCompleto ? 'object-contain' : 'object-cover'} ${espejo ? 'scale-x-[-1]' : ''}`
      : 'sr-only'} />
}
