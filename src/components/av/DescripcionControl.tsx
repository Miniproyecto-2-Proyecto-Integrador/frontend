import { useEffect, useId, useState } from 'react'
import type { ReactNode } from 'react'

export function DescripcionControl({ texto, children }: {
  texto: string
  children: (descripcion: { 'aria-describedby': string }) => ReactNode
}) {
  const id = useId()
  const [sobreControl, setSobreControl] = useState(false)
  const [enFoco, setEnFoco] = useState(false)
  const [cerrado, setCerrado] = useState(false)
  const visible = (sobreControl || enFoco) && !cerrado

  useEffect(() => {
    if (!visible) return
    function cerrar(evento: KeyboardEvent) {
      if (evento.key === 'Escape') setCerrado(true)
    }
    document.addEventListener('keydown', cerrar)
    return () => document.removeEventListener('keydown', cerrar)
  }, [visible])

  return (
    <div className="shrink-0 sm:relative"
      onMouseEnter={() => { setSobreControl(true); setCerrado(false) }}
      onMouseLeave={() => setSobreControl(false)}
      onFocus={evento => {
        if (evento.target.getAttribute('aria-describedby') !== id) return
        setEnFoco(true)
        setCerrado(false)
      }}
      onBlur={() => setEnFoco(false)}>
      {children({ 'aria-describedby': id })}
      <span id={id} role="tooltip"
        className={visible
          ? 'absolute bottom-full left-1/2 z-30 w-max max-w-[min(15rem,calc(100vw-2rem))] -translate-x-1/2 pb-2 motion-safe:animate-[aparecer-control_120ms_ease-out]'
          : 'hidden'}>
        <span className="block rounded-md bg-texto px-3 py-2 text-sm text-papel">{texto}</span>
      </span>
    </div>
  )
}
