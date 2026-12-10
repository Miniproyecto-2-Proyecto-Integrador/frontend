import type { ReactNode } from 'react'

const colores = {
  hoja: 'bg-hoja-suave text-bosque',
  cafe: 'bg-arena text-acento',
  arena: 'bg-arena text-texto',
  papel: 'bg-papel text-texto',
}

export function Chip({
  icono,
  color = 'hoja',
  children,
  compacto = false,
}: {
  icono?: ReactNode
  color?: keyof typeof colores
  children: ReactNode
  compacto?: boolean
}) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-2 rounded-full font-bold ${compacto ? 'px-2 py-0.5 text-xs' : 'px-3 py-1 text-base'} ${colores[color]}`}
    >
      {icono}
      {children}
    </span>
  )
}
