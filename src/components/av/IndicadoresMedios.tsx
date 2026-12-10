import { LoaderCircle, Mic, MicOff, TriangleAlert, Video, VideoOff } from 'lucide-react'
import { etiquetaCamara, etiquetaMicrofono } from '../../services/av'
import type { EstadoRecuadro } from '../../services/av'
import type { Medios } from '../../types/av'

// US-09: estado de cámara y micrófono de un recuadro. «Apagado» se ve por el ícono tachado y no solo por el color; el texto que
// lee el lector de pantalla va en el recuadro (describirRecuadro), así que todo esto se oculta a las tecnologías de apoyo.
// Va dentro del pie del recuadro (junto al nombre), no flotando aparte: así nunca se montan aunque el recuadro sea angosto.
export function IndicadoresMedios({ medios, compacto }: { medios: Medios | null; compacto: boolean }) {
  const icono = compacto ? 'size-3.5' : 'size-4'
  return (
    <span aria-hidden="true" className={`flex shrink-0 items-center gap-1 rounded-md bg-papel px-1.5 py-0.5 text-texto`}>
      <span title={etiquetaMicrofono(medios?.microfono)}>{medios?.microfono === 'activo' ? <Mic className={icono} /> : <MicOff className={icono} />}</span>
      <span title={etiquetaCamara(medios?.camara)}>{medios?.camara === 'activo' ? <Video className={icono} /> : <VideoOff className={icono} />}</span>
    </span>
  )
}

// Estados de carga y error de la conexión con ese participante. Conectado y «sin llamada» no muestran nada (el segundo se
// entiende por los íconos tachados y se dice en el texto accesible).
export function EstadoConexionRecuadro({ estado, compacto }: { estado: EstadoRecuadro; compacto: boolean }) {
  if (estado !== 'conectando' && estado !== 'fallido') return null
  const falla = estado === 'fallido'
  return (
    <span aria-hidden="true" className={`inline-flex items-center gap-1 rounded-full bg-papel px-2 py-0.5 text-xs font-bold ${falla ? 'text-error' : 'text-texto'}`}>
      {falla ? <TriangleAlert className="size-4 shrink-0" /> : <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" />}
      <span className={compacto ? 'hidden min-[26rem]:inline' : ''}>{falla ? 'Sin conexión' : 'Conectando…'}</span>
    </span>
  )
}
