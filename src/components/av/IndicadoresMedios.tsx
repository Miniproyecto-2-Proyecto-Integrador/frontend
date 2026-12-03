import { LoaderCircle, Mic, MicOff, TriangleAlert, Video, VideoOff } from 'lucide-react'
import { etiquetaCamara, etiquetaMicrofono } from '../../services/av'
import type { EstadoRecuadro } from '../../services/av'
import type { Medios } from '../../types/av'

// US-09: estado de cámara y micrófono de un recuadro. «Apagado» se ve por el ícono tachado y no solo por el color; el texto que
// lee el lector de pantalla va en el recuadro (describirRecuadro), así que todo esto se oculta a las tecnologías de apoyo.
export function IndicadoresMedios({ medios, compacto }: { medios: Medios | null; compacto: boolean }) {
  const icono = compacto ? 'size-4 lg:size-5' : 'size-5'
  return (
    <span aria-hidden="true" className={`absolute right-3 bottom-3 flex items-center gap-1.5 rounded-xl bg-papel px-2 py-1.5 text-texto ${compacto ? 'max-lg:right-1 max-lg:bottom-1 max-lg:gap-1 max-lg:px-1.5 max-lg:py-1' : ''}`}>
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
    <span aria-hidden="true" className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-papel px-3 py-1 text-sm font-bold ${falla ? 'text-error' : 'text-texto'} ${compacto ? 'max-lg:top-1 max-lg:left-1 max-lg:px-1.5 max-lg:py-0.5' : ''}`}>
      {falla ? <TriangleAlert className="size-4 shrink-0" /> : <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" />}
      <span className={compacto ? 'max-lg:hidden' : ''}>{falla ? 'Sin conexión' : 'Conectando…'}</span>
    </span>
  )
}
