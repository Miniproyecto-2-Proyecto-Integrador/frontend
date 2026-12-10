import { LoaderCircle, Users } from 'lucide-react'
import type { ReactNode } from 'react'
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
// «compacto» (solo cuenta en pantallas chicas): con el chat abierto los recuadros pasan a una tira horizontal
// para que el chat y los participantes se vean a la vez, sin taparse.
// US-12: con «av» cada recuadro muestra el video (y reproduce el audio) de quien se unió con cámara y micrófono; la lista base
// sigue siendo la presencia de la sala, así que quien no se unió conserva su avatar.
// US-09: cada recuadro dice quién es y si su cámara y su micrófono están encendidos (íconos tachados y texto para el lector de pantalla)
// y muestra cuando la conexión con esa persona está cargando o falló. La rejilla se reorganiza sola según cuántas personas hay.
// «acciones» (por ejemplo, silenciar a los demás) se ubica a la derecha del título.
export function ListaParticipantes({ participantes, estado, miNombre, miAvatar, compacto = false, av, acciones, idSala }: {
  participantes: Participante[]; estado: EstadoConexion; miNombre?: string; miAvatar?: string; compacto?: boolean; acciones?: ReactNode
  idSala?: string
  av?: { vista: VistaAv; flujoLocal: MediaStream | null; silenciado: boolean; medios?: Medios; capturando?: { camara: boolean; microfono: boolean } }
}) {
  const recuadros = combinarParticipantes(participantes, av?.vista ?? null, av?.flujoLocal ?? null, miNombre)
  const n = participantes.length
  const rejilla = n <= 1 ? 'grid-cols-1' : n === 2 ? 'grid-cols-1 sm:grid-cols-2' : n <= 4 ? 'grid-cols-2'
    : n <= 6 ? 'grid-cols-2 lg:grid-cols-3' : 'grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
  const c = compacto
  return <section className="flex min-h-full flex-col">
    <div className={`flex items-center justify-between gap-2 pb-3 ${c ? 'max-lg:pb-2' : ''}`}>
      <h2 id="titulo-participantes" className={`flex min-w-0 items-center gap-2 px-1 text-lg text-papel ${c ? 'max-lg:text-base' : ''}`}>
        <Users aria-hidden="true" size={20} className="shrink-0" />
        Participantes <span className="numeros">({participantes.length})</span>
      </h2>
      {acciones}
    </div>
    {participantes.length === 0
      ? <p className="my-auto py-10 text-center text-papel">{estado === 'sin-conexion' ? 'No pudimos ver quién está en la sala. Cuando vuelva la conexión se actualizará.' : 'Buscando quién está en la sala…'}</p>
      : <ul aria-labelledby="titulo-participantes" tabIndex={c ? 0 : undefined}
        className={`grid min-h-0 flex-1 auto-rows-fr gap-3 ${rejilla} ${c ? 'max-lg:flex max-lg:flex-none max-lg:gap-2 max-lg:overflow-x-auto max-lg:pb-1' : ''}`}>
        {recuadros.map(recuadro => {
          const { participante: p, esYo } = recuadro
          const r = esYo && av?.medios ? { ...recuadro, medios: av.medios, flujo: av.flujoLocal } : recuadro
          const cargando = esYo && av?.capturando
          const activando = cargando && [
            cargando.camara && 'Activando cámara…',
            cargando.microfono && 'Activando micrófono…',
          ].filter(Boolean).join(' ')
          const estadoR = estadoDelRecuadro(r, av?.vista.fase)
          const mostrarVideo = !!r.flujo && r.medios?.camara === 'activo' && tieneVideo(r.flujo)
          const avatar = p.avatar ?? (esYo ? miAvatar : undefined)
          const tamano = c ? 'size-12 lg:size-40' : 'size-16 sm:size-32 lg:size-40'
          return <li key={r.clave} className={`relative flex min-h-40 min-w-0 items-center justify-center rounded-3xl px-2 pt-9 pb-14 sm:pb-11 lg:min-h-36 lg:p-0 ${p.esAnfitrion ? 'border-4 border-papel' : 'border-2 border-arena/70'} ${tonoDe(p.nombre)} ${c ? 'max-lg:h-28 max-lg:min-h-0 max-lg:w-36 max-lg:shrink-0 max-lg:rounded-2xl max-lg:pt-7 max-lg:pb-8' : ''}`}>
            <span className="sr-only">{describirRecuadro(r, estadoR)}</span>
            {r.flujo && <ReproductorMedios flujo={r.flujo} silenciado={esYo || !!av?.silenciado} mostrarVideo={mostrarVideo} espejo={esYo} />}
            {mostrarVideo ? null : avatar
              ? <AvatarUsuario valor={avatar} tamano={tamano} redondo borde={c ? 'border-2 border-papel lg:border-4' : 'border-4 border-papel'} />
              : <span aria-hidden="true" className={`flex ${tamano} items-center justify-center rounded-full border-4 border-papel bg-arena font-titulo font-extrabold text-bosque ${c ? 'border-2 text-2xl lg:border-4 lg:text-6xl' : 'text-4xl sm:text-6xl'}`}>{p.nombre.slice(0, 1).toUpperCase()}</span>}
            {activando ? <span aria-hidden="true" className="absolute top-3 left-3 inline-flex max-w-[calc(100%-1.5rem)] items-center gap-1 rounded-xl bg-papel px-2 py-1 text-sm font-bold text-texto">
              <LoaderCircle aria-hidden="true" size={16} className="shrink-0 motion-safe:animate-spin" />{activando}
            </span> : <EstadoConexionRecuadro estado={estadoR} compacto={c} />}
            {p.esAnfitrion && <span aria-hidden="true" className={`absolute top-3 right-3 ${activando ? 'top-14!' : ''} ${c ? 'max-lg:top-1 max-lg:right-1 max-lg:*:px-2 max-lg:*:py-0 max-lg:*:text-sm' : ''}`}><Chip color="cafe">Anfitrión</Chip></span>}
            {/* Pie del recuadro: nombre (hasta 2 líneas) e indicadores en una fila; el nombre cede espacio, nunca se montan. */}
            <span aria-hidden="true" className={`absolute inset-x-2 bottom-2 flex items-end justify-between gap-1.5 sm:inset-x-3 sm:bottom-3 sm:gap-2 ${c ? 'max-lg:inset-x-1 max-lg:bottom-1 max-lg:gap-1' : ''}`}>
              <span className={`min-w-0 rounded-xl bg-papel px-2 py-1 text-sm text-texto sm:px-3 sm:py-1.5 sm:text-base ${c ? 'max-lg:px-2 max-lg:py-0.5 max-lg:text-sm' : ''}`}>
                <span className={`line-clamp-2 break-all font-bold ${c ? 'max-lg:line-clamp-1' : ''}`}>{p.nombre}{esYo && <span className="font-normal"> (tú)</span>}</span>
              </span>
              <IndicadoresMedios medios={r.medios} compacto={c} />
            </span>
          </li>
        })}
      </ul>}
    {estado === 'conectada' && n === 1 && recuadros[0]?.esYo && idSala && (
      <div className={`mt-3 rounded-xl bg-papel p-3 text-texto ${c ? 'max-lg:hidden' : ''}`}>
        <p>Aún no hay nadie más. Comparte el ID de la sala para que tu grupo entre.</p>
        <CopiarIdSala id={idSala} variante="compacto" />
      </div>
    )}
    {estado === 'sin-conexion' && participantes.length > 0 && <p className="pt-2 text-sm text-papel">Sin conexión: la lista puede estar desactualizada.</p>}
  </section>
}
