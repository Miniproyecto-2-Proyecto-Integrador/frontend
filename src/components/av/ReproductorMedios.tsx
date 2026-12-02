import { useEffect, useRef, useState } from 'react'
import { Button } from '../common/Button'

// US-12: reproduce un flujo (cámara y micrófono) dentro de un recuadro. El video propio va siempre silenciado para evitar eco.
// Si el navegador bloquea el audio automático, se ofrece un botón para activarlo.
export function ReproductorMedios({ flujo, silenciado, mostrarVideo, espejo = false }: {
  flujo: MediaStream; silenciado: boolean; mostrarVideo: boolean; espejo?: boolean
}) {
  const elemento = useRef<HTMLVideoElement>(null)
  const [bloqueado, setBloqueado] = useState(false)

  useEffect(() => {
    const video = elemento.current
    if (!video) return
    video.srcObject = flujo
    video.play().then(() => setBloqueado(false), () => setBloqueado(true))
    return () => { video.srcObject = null }
  }, [flujo])
  useEffect(() => { if (elemento.current) elemento.current.muted = silenciado }, [silenciado])
  // Entrar a la sala no requiere un clic, así que el navegador puede bloquear el sonido: el primer gesto de la persona lo activa.
  useEffect(() => {
    if (!bloqueado) return
    const reproducir = () => { elemento.current?.play().then(() => setBloqueado(false), () => undefined) }
    window.addEventListener('pointerdown', reproducir, { once: true })
    window.addEventListener('keydown', reproducir, { once: true })
    return () => { window.removeEventListener('pointerdown', reproducir); window.removeEventListener('keydown', reproducir) }
  }, [bloqueado])

  return (
    <>
      {/* Con la cámara apagada el elemento sigue en el DOM (reproduce el audio) pero no se ve. */}
      <video ref={elemento} autoPlay playsInline aria-hidden="true"
        className={mostrarVideo ? `absolute inset-0 size-full rounded-[inherit] object-cover ${espejo ? 'scale-x-[-1]' : ''}` : 'sr-only'} />
      {bloqueado && !silenciado && (
        <Button variante="secundario" className="absolute inset-x-3 bottom-12 z-10" onClick={() => elemento.current?.play().then(() => setBloqueado(false), () => undefined)}>
          Activar sonido
        </Button>
      )}
    </>
  )
}
