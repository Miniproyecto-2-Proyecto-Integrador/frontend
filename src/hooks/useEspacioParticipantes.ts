import { useEffect, useRef, useState } from 'react'

export function useEspacioParticipantes() {
  const contenedor = useRef<HTMLDivElement>(null)
  const [espacio, setEspacio] = useState({ ancho: 0, alto: 0, lateral: false })
  useEffect(() => {
    const elemento = contenedor.current
    if (!elemento || typeof ResizeObserver === 'undefined') return
    const escritorio = window.matchMedia('(min-width: 64rem)')
    function medir() {
      if (!elemento) return
      const siguiente = { ancho: elemento.clientWidth, alto: elemento.clientHeight, lateral: escritorio.matches }
      setEspacio(previo => previo.ancho === siguiente.ancho && previo.alto === siguiente.alto && previo.lateral === siguiente.lateral ? previo : siguiente)
    }
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    escritorio.addEventListener('change', medir)
    return () => { observador.disconnect(); escritorio.removeEventListener('change', medir) }
  }, [])
  return { contenedor, ...espacio }
}
