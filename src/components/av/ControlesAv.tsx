import { Mic, MicOff, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import type { Dispositivo } from '../../services/medios'
import type { Medios } from '../../types/av'
import { Button } from '../common/Button'

// US-12: micrófono y cámara son dos opciones separadas y están apagadas al entrar; encenderlas o apagarlas nunca impide ver
// y oír a los demás. El ícono muestra el estado (tachado = apagado) y el texto la acción. En celular son botones cuadrados de
// solo ícono (el texto queda para el lector de pantalla) para que la barra de la sala quepa en una sola fila.
// Las clases «max-sm:» ganan sobre las del Button, que no fusiona las suyas con las que recibe.
const cuadrado = 'shrink-0 max-sm:size-11 max-sm:px-0'

export function ControlesAv({ medios, capturando, disponible, onCamara, onMicrofono }: {
  medios: Medios; capturando: Record<Dispositivo, boolean>; disponible: boolean; onCamara: () => void; onMicrofono: () => void
}) {
  const microfono = medios.microfono === 'activo'
  const camara = medios.camara === 'activo'
  return (
    <>
      <Button variante="secundario" className={cuadrado} onClick={onMicrofono} disabled={!disponible || capturando.microfono}>
        {microfono ? <Mic aria-hidden="true" size={20} className="shrink-0" /> : <MicOff aria-hidden="true" size={20} className="shrink-0" />}
        <span className="max-sm:sr-only">{microfono ? 'Silenciar micrófono' : 'Activar micrófono'}</span>
      </Button>
      <Button variante="secundario" className={cuadrado} onClick={onCamara} disabled={!disponible || capturando.camara}>
        {camara ? <Video aria-hidden="true" size={20} className="shrink-0" /> : <VideoOff aria-hidden="true" size={20} className="shrink-0" />}
        <span className="max-sm:sr-only">{camara ? 'Apagar cámara' : 'Activar cámara'}</span>
      </Button>
    </>
  )
}

// S4-C09: bajar el sonido de los demás. Vive junto a la lista de participantes (es sobre quienes se oyen) y no en la barra de
// controles, que en celular solo tiene sitio para micrófono, cámara, chat, administrar y salir.
export function SilenciarDemas({ silenciado, compacto = false, onAlternar }: { silenciado: boolean; compacto?: boolean; onAlternar: () => void }) {
  return (
    <Button variante="secundario" className={`shrink-0 max-sm:px-0 ${compacto ? 'max-lg:min-h-9 max-sm:size-9' : 'max-sm:size-11'}`} onClick={onAlternar} aria-pressed={silenciado}>
      {silenciado ? <VolumeX aria-hidden="true" size={20} className="shrink-0" /> : <Volume2 aria-hidden="true" size={20} className="shrink-0" />}
      <span className="max-sm:sr-only">{silenciado ? 'Escuchar a los demás' : 'Silenciar a los demás'}</span>
    </Button>
  )
}
