import { ScreenShare } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { Presentacion } from '../../services/av'
import { tieneVideo } from '../../services/av'
import { Chip } from '../common/Chip'
import { ReproductorMedios } from './ReproductorMedios'

export function AnunciosPresentacion({ presentaciones }: { presentaciones: Presentacion[] }) {
  const region = useRef<HTMLParagraphElement>(null)
  const aviso = useRef<HTMLParagraphElement>(null)
  const anterior = useRef(new Map<string, Presentacion>())

  useEffect(() => {
    const actuales = new Map(presentaciones.map(p => [p.conexionAvId, p]))
    const iniciaron = presentaciones.filter(p => !anterior.current.has(p.conexionAvId))
    const terminaron = [...anterior.current.values()].filter(p => !actuales.has(p.conexionAvId))
    anterior.current = actuales
    const textos = [
      ...iniciaron.map(p => p.propia ? 'Empezaste a presentar.' : `${p.nombre} empezó a presentar.`),
      ...terminaron.map(p => p.propia ? 'Dejaste de compartir tu pantalla.' : `${p.nombre} dejó de presentar.`),
    ]
    if (!textos.length) return
    if (region.current) region.current.textContent = textos.join(' ')
    if (aviso.current) {
      aviso.current.textContent = iniciaron.filter(p => !p.propia).map(p => `${p.nombre} empezó a presentar.`).join(' ')
    }
  }, [presentaciones])

  return <>
    <p ref={region} role="status" className="sr-only" />
    <p ref={aviso} aria-hidden="true" className="rounded-xl bg-exito-fondo px-3 py-1 text-sm text-exito empty:hidden" />
  </>
}

export function EscenarioPresentaciones({ presentaciones, compacto }: { presentaciones: Presentacion[]; compacto: boolean }) {
  if (!presentaciones.length) return null
  return <section aria-label="Pantallas compartidas" tabIndex={presentaciones.length > 1 ? 0 : undefined}
    className="min-h-0 min-w-0 focus-visible:-outline-offset-4 lg:overflow-x-hidden lg:overflow-y-auto">
    <div className={`grid min-w-0 gap-3 lg:h-full lg:auto-rows-[minmax(8rem,1fr)] ${presentaciones.length > 1 ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
      {presentaciones.map(p => <figure key={p.conexionAvId} className="min-h-0 min-w-0 lg:flex lg:flex-col">
        <figcaption className="mb-2 min-w-0 shrink-0 break-words text-center">
          {p.propia ? 'Vista previa de lo que ven los demás' : <Chip color="papel" icono={<ScreenShare aria-hidden="true" size={16} className="shrink-0" />}>
            <span className="min-w-0 truncate" title={`${p.nombre} está presentando`}>{p.nombre} está presentando</span>
          </Chip>}
        </figcaption>
        <div className="relative grid aspect-video min-h-24 w-full min-w-0 place-items-center overflow-hidden rounded-2xl bg-corteza max-lg:max-h-[max(6rem,calc(100cqh-3.5rem))] lg:aspect-auto lg:min-h-0 lg:flex-1">
          {p.flujo && tieneVideo(p.flujo)
            ? <ReproductorMedios flujo={p.flujo} silenciado mostrarVideo contenidoCompleto />
            : <p className="p-3 text-center">Esperando el video de la pantalla compartida…</p>}
        </div>
      </figure>)}
    </div>
    {!compacto && <p className="mt-2 text-sm lg:hidden">Gira el celular para ver la pantalla más grande.</p>}
  </section>
}
