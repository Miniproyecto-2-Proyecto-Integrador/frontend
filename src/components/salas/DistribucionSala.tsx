import type { ReactNode } from 'react'

export function DistribucionSala({ chatAbierto, escenario, chat }: {
  chatAbierto: boolean; escenario: ReactNode; chat: ReactNode
}) {
  // El panel sigue montado; su atributo hidden lo retira de la cuadrícula y del orden de foco.
  return <div className={`grid min-h-0 min-w-0 flex-1 gap-2 sm:gap-3 ${chatAbierto
    ? 'grid-cols-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,1fr)_clamp(19rem,27vw,25rem)] lg:grid-rows-1'
    : 'grid-cols-1 grid-rows-1'}`}>
    {escenario}
    {chat}
  </div>
}
