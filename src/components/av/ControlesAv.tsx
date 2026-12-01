import { LoaderCircle, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import type { VistaAv } from '../../services/realtime/audioVideo'
import { Button } from '../common/Button'

// US-12: unirse o dejar la llamada con cámara y micrófono. Los controles completos (silenciar el propio micrófono, apagar la
// cámara, compartir pantalla) son del Sprint 5. «Silenciar a los demás» baja el sonido de quienes se oyen en la sala.
export function ControlesAv({ vista, capturando, silenciado, onUnirse, onSalir, onAlternarSilencio }: {
  vista: VistaAv; capturando: boolean; silenciado: boolean; onUnirse: () => void; onSalir: () => void; onAlternarSilencio: () => void
}) {
  const unido = vista.fase === 'activo'
  const ocupado = capturando || vista.fase === 'conectando'
  if (unido) {
    return (
      <>
        <Button variante="secundario" onClick={onAlternarSilencio} aria-pressed={silenciado}>
          {silenciado ? <VolumeX aria-hidden="true" size={20} /> : <Volume2 aria-hidden="true" size={20} />}
          <span className="max-sm:sr-only">{silenciado ? 'Escuchar a los demás' : 'Silenciar a los demás'}</span>
        </Button>
        <Button variante="secundario" onClick={onSalir}>
          <VideoOff aria-hidden="true" size={20} />
          <span className="max-sm:sr-only">Detener cámara y micrófono</span>
        </Button>
      </>
    )
  }
  if (ocupado) {
    return (
      <Button disabled>
        <LoaderCircle aria-hidden="true" size={20} className="motion-safe:animate-spin" />
        Conectando…
      </Button>
    )
  }
  return (
    <Button onClick={onUnirse}>
      <Video aria-hidden="true" size={20} />
      <span className="sm:hidden">Unirse</span>
      <span className="max-sm:hidden">Unirse con cámara y micrófono</span>
    </Button>
  )
}
