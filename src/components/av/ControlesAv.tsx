import { Mic, MicOff, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import type { Dispositivo } from '../../services/medios'
import type { VistaAv } from '../../services/realtime/audioVideo'
import type { Medios } from '../../types/av'
import { Button } from '../common/Button'

// US-12: micrófono y cámara son dos opciones separadas y están apagadas al entrar; encenderlas o apagarlas nunca impide ver
// y oír a los demás. El ícono muestra el estado (tachado = apagado) y el texto la acción. Compartir pantalla es del Sprint 5.
export function ControlesAv({ vista, medios, capturando, silenciado, disponible, onCamara, onMicrofono, onAlternarSilencio }: {
  vista: VistaAv; medios: Medios; capturando: Record<Dispositivo, boolean>; silenciado: boolean; disponible: boolean
  onCamara: () => void; onMicrofono: () => void; onAlternarSilencio: () => void
}) {
  const microfono = medios.microfono === 'activo'
  const camara = medios.camara === 'activo'
  const clase = 'min-w-0 px-3 sm:px-6'
  return (
    <>
      <Button variante="secundario" className={clase} onClick={onMicrofono} disabled={!disponible || capturando.microfono}>
        {microfono ? <Mic aria-hidden="true" size={20} className="shrink-0" /> : <MicOff aria-hidden="true" size={20} className="shrink-0" />}
        <span className="max-sm:sr-only">{microfono ? 'Silenciar micrófono' : 'Activar micrófono'}</span>
      </Button>
      <Button variante="secundario" className={clase} onClick={onCamara} disabled={!disponible || capturando.camara}>
        {camara ? <Video aria-hidden="true" size={20} className="shrink-0" /> : <VideoOff aria-hidden="true" size={20} className="shrink-0" />}
        <span className="max-sm:sr-only">{camara ? 'Apagar cámara' : 'Activar cámara'}</span>
      </Button>
      {vista.fase === 'activo' && (
        <Button variante="secundario" className={clase} onClick={onAlternarSilencio} aria-pressed={silenciado}>
          {silenciado ? <VolumeX aria-hidden="true" size={20} className="shrink-0" /> : <Volume2 aria-hidden="true" size={20} className="shrink-0" />}
          <span className="max-sm:sr-only">{silenciado ? 'Escuchar a los demás' : 'Silenciar a los demás'}</span>
        </Button>
      )}
    </>
  )
}
