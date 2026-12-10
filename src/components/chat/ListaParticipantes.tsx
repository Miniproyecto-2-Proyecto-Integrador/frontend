import { LoaderCircle, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { useEspacioParticipantes } from '../../hooks/useEspacioParticipantes'
import { distribuirParticipantes, inicioFilaIncompleta, SEPARACION_TARJETAS } from '../../services/distribucionParticipantes'
import type { RegistrarBloqueoAudio } from '../../hooks/useAudioRemoto'
import { combinarParticipantes, describirRecuadro, estadoDelRecuadro, tieneVideo } from '../../services/av'
import type { VistaAv } from '../../services/realtime/audioVideo'
import type { EstadoConexion } from '../../services/realtime/salaTiempoReal'
import type { Medios } from '../../types/av'
import type { Participante } from '../../types/chat'
import { EstadoConexionRecuadro, IndicadoresMedios } from '../av/IndicadoresMedios'
import { ReproductorMedios } from '../av/ReproductorMedios'
import { AvatarUsuario } from '../common/AvatarUsuario'
import { Chip } from '../common/Chip'
import { CopiarIdSala } from '../common/CopiarIdSala'

// Una sola familia de cafés: el avatar (claro) y el nombre (papel) resaltan con contraste alto sobre todos.
const tonos = ['bg-cafe-medio', 'bg-acento', 'bg-corteza']
function tonoDe(nombre: string) {
  let h = 0
  for (const c of nombre) h = (h * 31 + (c.codePointAt(0) ?? 0)) >>> 0
  return tonos[h % tonos.length]
}

// US-10: quién está ahora en la sala. El servidor entrega la lista (sin duplicar pestañas) y la actualiza
// cuando alguien entra o sale; el anfitrión aparece primero.
// Diseño: «escenario» de recuadros que llenan la pantalla, como una videollamada (sin cámara: avatar o inicial + nombre).
// US-12: con «av» cada recuadro muestra el video (y reproduce el audio) de quien se unió con cámara y micrófono; la lista base
// sigue siendo la presencia de la sala, así que quien no se unió conserva su avatar.
// US-09: cada recuadro dice quién es y si su cámara y su micrófono están encendidos (íconos tachados y texto para el lector de pantalla)
// y muestra cuando la conexión con esa persona está cargando o falló. La rejilla se reorganiza sola según cuántas personas hay.
// «acciones» (por ejemplo, silenciar a los demás) se ubica a la derecha del título.
export function ListaParticipantes({ participantes, estado, miNombre, miAvatar, compacto = false, av, acciones, idSala, presentando = false }: {
  participantes: Participante[]; estado: EstadoConexion; miNombre?: string; miAvatar?: string; compacto?: boolean; acciones?: ReactNode
  idSala?: string; presentando?: boolean
  av?: { vista: VistaAv; flujoLocal: MediaStream | null; silenciado: boolean; registrarBloqueo?: RegistrarBloqueoAudio; medios?: Medios; capturando?: { camara: boolean; microfono: boolean } }
}) {
  const recuadros = combinarParticipantes(participantes, av?.vista ?? null, av?.flujoLocal ?? null, miNombre)
  const n = participantes.length
  const salaVacia = estado === 'conectada' && n === 1 && !!recuadros[0]?.esYo && !!idSala
  const { contenedor, aviso, ancho, alto, lateral } = useEspacioParticipantes(salaVacia)
  const ajustada = distribuirParticipantes(n, ancho, alto, presentando ? lateral ? 'columna' : 'debajo' : 'normal')
  const filas = ajustada ? Math.ceil(n / ajustada.columnas) : 0
  const desplazable = ajustada && (!presentando || lateral) && filas * ajustada.alto + (filas - 1) * SEPARACION_TARJETAS > alto
  const estilo = ajustada ? {
    gridTemplateColumns: `repeat(${ajustada.columnas * 2}, minmax(0, 1fr))`,
    width: ajustada.columnas * ajustada.ancho + (ajustada.columnas - 1) * SEPARACION_TARJETAS,
    gridAutoRows: ajustada.alto,
    gap: SEPARACION_TARJETAS,
  } : undefined
  const reducido = compacto || presentando
  return <section className={`flex h-full min-h-0 min-w-0 flex-col ${presentando ? 'max-lg:h-auto' : ''}`}>
    <div className="flex flex-wrap items-center justify-between gap-1 pb-2">
      <h2 id="titulo-participantes" className={`flex min-w-0 items-center gap-1.5 px-1 text-base text-papel ${presentando ? 'lg:gap-1 lg:px-0 lg:text-sm' : ''}`}>
        <Users aria-hidden="true" size={18} className="shrink-0" />
        Participantes <span className="numeros">({n})</span>
      </h2>
      {acciones}
    </div>
    <div ref={contenedor} tabIndex={desplazable ? 0 : undefined} className={`flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto ${presentando ? 'max-lg:flex-none max-lg:overflow-visible' : ''}`}>
    {n === 0
      ? <p className="my-auto py-8 text-center text-papel">{estado === 'sin-conexion' ? 'No pudimos ver quién está en la sala. Cuando vuelva la conexión se actualizará.' : 'Buscando quién está en la sala…'}</p>
      : <ul aria-labelledby="titulo-participantes" style={estilo}
        className={ajustada ? 'mx-auto my-auto grid max-w-full shrink-0' : 'grid grid-cols-1 gap-2 sm:grid-cols-2'}>
        {recuadros.map((recuadro, indice) => {
          const { participante: p, esYo } = recuadro
          const r = esYo && av?.medios ? { ...recuadro, medios: av.medios, flujo: av.flujoLocal } : recuadro
          const cargando = esYo && av?.capturando
          const activando = cargando && [
            cargando.camara && 'Activando cámara…',
            cargando.microfono && 'Activando micrófono…',
          ].filter(Boolean).join(' ')
          const estadoR = estadoDelRecuadro(r, av?.vista.fase)
          const mostrarVideo = !r.medios?.presentando && !!r.flujo && r.medios?.camara === 'activo' && tieneVideo(r.flujo)
          const avatar = p.avatar ?? (esYo ? miAvatar : undefined)
          const tamano = reducido ? 'size-[min(84cqh,52cqw,5.5rem)]' : 'size-[min(80cqh,55cqw,12rem)]'
          const inicio = ajustada ? inicioFilaIncompleta(indice, n, ajustada.columnas) : undefined
          return <li key={r.clave} style={ajustada ? { gridColumn: inicio ? `${inicio} / span 2` : 'span 2' } : undefined} className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border ${p.esAnfitrion ? 'border-papel' : 'border-arena/70'} ${tonoDe(p.nombre)}`}>
            <span className="sr-only">{describirRecuadro(r, estadoR)}{r.medios?.presentando ? ' Presentando.' : ''}</span>
            {(activando || p.esAnfitrion || r.medios?.presentando || estadoR === 'conectando' || estadoR === 'fallido') && (
              <div aria-hidden="true" className="flex min-w-0 flex-wrap items-center gap-1 px-1.5 pt-1.5">
                {activando ? <span className="inline-flex items-center gap-1 rounded-full bg-papel px-2 py-0.5 text-xs font-bold text-texto">
                  <LoaderCircle size={12} className="shrink-0 motion-safe:animate-spin" />{activando}
                </span> : <EstadoConexionRecuadro estado={estadoR} compacto={reducido} />}
                {p.esAnfitrion && <Chip color="papel" compacto>Anfitrión</Chip>}
                {r.medios?.presentando && <Chip color="arena" compacto>Presentando</Chip>}
              </div>
            )}
            <div className={`relative grid min-h-10 min-w-0 flex-1 place-items-center [container-type:size] ${mostrarVideo ? 'bg-corteza' : ''}`}>
              {r.flujo && <ReproductorMedios flujo={r.flujo} silenciado={esYo || !!av?.silenciado} audioEsperado={r.medios?.microfono === 'activo'}
                mostrarVideo={mostrarVideo} espejo={esYo} contenidoCompleto registrarBloqueo={esYo ? undefined : av?.registrarBloqueo} />}
              {mostrarVideo ? null : avatar
                ? <AvatarUsuario valor={avatar} tamano={tamano} redondo borde="border-2 border-papel" />
                : <span aria-hidden="true" className={`grid ${tamano} place-items-center rounded-full border-2 border-papel bg-arena font-titulo text-2xl font-extrabold text-bosque`}>{p.nombre.slice(0, 1).toUpperCase()}</span>}
            </div>
            <span aria-hidden="true" className="flex min-w-0 items-center justify-between gap-1 px-1.5 py-1">
              <span title={p.nombre} className="min-w-0 truncate rounded-md bg-papel px-1.5 py-0.5 text-sm font-bold text-texto">
                {p.nombre}{esYo && <span className="font-normal"> (tú)</span>}
              </span>
              <IndicadoresMedios medios={r.medios} compacto={reducido} />
            </span>
          </li>
        })}
      </ul>}
    {salaVacia && idSala && <div ref={aviso} className="shrink-0 pt-2">
      <div className="rounded-xl bg-papel px-3 py-2 text-texto">
        <p>Aún no hay nadie más. Comparte el ID de la sala para que tu grupo entre.</p>
        <CopiarIdSala id={idSala} variante="compacto" />
      </div>
    </div>}
    </div>
    {estado === 'sin-conexion' && participantes.length > 0 && <p className="pt-2 text-sm text-papel">Sin conexión: la lista puede estar desactualizada.</p>}
  </section>
}
