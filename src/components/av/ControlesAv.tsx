import { LoaderCircle, Mic, MicOff, Video, VideoOff, Volume2, VolumeX } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Dispositivo } from '../../services/medios'
import type { Medios } from '../../types/av'
import { Button } from '../common/Button'
import { DescripcionControl } from './DescripcionControl'

// US-12: micrófono y cámara son dos opciones separadas y están apagadas al entrar; encenderlas o apagarlas nunca impide ver
// y oír a los demás. El ícono muestra el estado (tachado = apagado) y el texto la acción. En celular son botones cuadrados de
// solo ícono (el texto queda para el lector de pantalla) para que la barra de la sala quepa en una sola fila.
// Las clases «max-sm:» ganan sobre las del Button, que no fusiona las suyas con las que recibe.
const cuadrado = 'shrink-0 max-lg:size-11 max-lg:px-0'

export function ControlesAv({ medios, capturando, disponible, onCamara, onMicrofono, bloqueoCamara, children }: {
  medios: Medios; capturando: Record<Dispositivo, boolean>; disponible: boolean; onCamara: () => void; onMicrofono: () => void
  bloqueoCamara?: string; children?: ReactNode
}) {
  return <div role="group" aria-label="Medios propios" className="flex shrink-0 items-center gap-2 max-[23rem]:gap-1">
    <ControlMedio tipo="microfono" activo={medios.microfono === 'activo'} pendiente={capturando.microfono}
      disponible={disponible} onAlternar={onMicrofono} />
    <ControlMedio tipo="camara" activo={medios.camara === 'activo'} pendiente={capturando.camara}
      disponible={disponible} bloqueo={bloqueoCamara} onAlternar={onCamara} />
    {children}
  </div>
}

const textos = {
  microfono: {
    encendido: 'Silenciar micrófono', apagado: 'Activar micrófono',
    ayudaEncendido: 'Tu micrófono está encendido. Pulsa para silenciarlo.',
    ayudaApagado: 'Tu micrófono está apagado. Pulsa para que te escuchen.',
    espera: 'Pidiendo permiso para el micrófono…', icono: Mic, iconoApagado: MicOff,
  },
  camara: {
    encendido: 'Apagar cámara', apagado: 'Activar cámara',
    ayudaEncendido: 'Tu cámara está encendida. Pulsa para apagarla.',
    ayudaApagado: 'Tu cámara está apagada. Pulsa para encenderla.',
    espera: 'Pidiendo permiso para la cámara…', icono: Video, iconoApagado: VideoOff,
  },
}

function ControlMedio({ tipo, activo, pendiente, disponible, onAlternar, bloqueo }: {
  tipo: Dispositivo; activo: boolean; pendiente: boolean; disponible: boolean; onAlternar: () => void; bloqueo?: string
}) {
  const texto = textos[tipo]
  const bloqueado = !!bloqueo || pendiente || (!disponible && !activo)
  const Icono = pendiente ? LoaderCircle : activo ? texto.icono : texto.iconoApagado
  const ayuda = bloqueo ?? (pendiente ? texto.espera : bloqueado ? 'Disponible cuando se conecten el audio y el video.'
    : activo ? texto.ayudaEncendido : texto.ayudaApagado)
  return (
    <DescripcionControl texto={ayuda}>
      {descripcion => <Button {...descripcion} variante="secundario" aria-disabled={bloqueado || undefined}
        className={`${cuadrado} aria-disabled:cursor-not-allowed aria-disabled:border-deshabilitado aria-disabled:bg-deshabilitado aria-disabled:text-texto-suave aria-disabled:translate-y-0 aria-disabled:scale-100 ${activo && !bloqueado ? 'bg-hoja-suave! hover:bg-hoja-suave!' : ''}`}
        onClick={() => { if (!bloqueado) onAlternar() }}>
        <Icono aria-hidden="true" size={20} className={pendiente ? 'shrink-0 motion-safe:animate-spin' : 'shrink-0'} />
        <span className="max-lg:sr-only">{pendiente ? 'Pidiendo permiso…' : activo ? texto.encendido : texto.apagado}</span>
        {pendiente && <span className="sr-only">{tipo === 'camara' ? ' Cámara' : ' Micrófono'}</span>}
      </Button>}
    </DescripcionControl>
  )
}

// S4-C09: bajar el sonido de los demás. Vive junto a la lista de participantes (es sobre quienes se oyen) y no en la barra de
// controles, que en celular solo tiene sitio para micrófono, cámara, chat, administrar y salir.
export function SilenciarDemas({ silenciado, compacto = false, enColumna = false, onAlternar }: { silenciado: boolean; compacto?: boolean; enColumna?: boolean; onAlternar: () => void }) {
  return (
    <Button variante="secundario" className={`shrink-0 max-sm:px-0 ${compacto ? 'max-lg:min-h-9 max-sm:size-9' : 'max-sm:size-11'} ${enColumna ? 'size-11! min-h-11! px-0!' : ''}`} onClick={onAlternar} aria-pressed={silenciado}>
      {silenciado ? <VolumeX aria-hidden="true" size={20} className="shrink-0" /> : <Volume2 aria-hidden="true" size={20} className="shrink-0" />}
      <span className={enColumna ? 'sr-only' : 'max-sm:sr-only'}>{silenciado ? 'Escuchar a los demás' : 'Silenciar a los demás'}</span>
    </Button>
  )
}
