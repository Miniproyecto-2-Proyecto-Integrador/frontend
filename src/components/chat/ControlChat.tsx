import { MessagesSquare } from 'lucide-react'
import type { Ref } from 'react'
import { DescripcionControl } from '../av/DescripcionControl'
import { Button } from '../common/Button'

export function ControlChat({ abierto, sinLeer, alternar, botonRef }: {
  abierto: boolean; sinLeer: number; alternar: () => void; botonRef?: Ref<HTMLButtonElement>
}) {
  const pendientes = abierto ? 0 : sinLeer
  const etiqueta = abierto ? 'Cerrar chat' : pendientes
    ? `Abrir chat, ${pendientes} ${pendientes === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}` : 'Abrir chat'
  return <DescripcionControl texto={abierto ? 'Oculta el chat de la sala.' : 'Abre el chat de la sala.'}>
    {descripcion => <Button {...descripcion} ref={botonRef} variante="secundario" onClick={alternar}
      aria-label={etiqueta} aria-expanded={abierto} aria-controls="panel-chat"
      className="relative max-lg:size-11 max-lg:px-0 aria-expanded:bg-hoja-suave lg:px-4">
      <MessagesSquare aria-hidden="true" size={20} className="shrink-0" />
      <span className="max-lg:sr-only">Chat</span>
      {pendientes > 0 && <span aria-hidden="true"
        className="absolute -top-1 -right-1 grid min-w-4 place-items-center rounded-full bg-primario px-1 text-xs leading-4 text-white lg:static">
        {pendientes > 99 ? '99+' : pendientes}
      </span>}
    </Button>}
  </DescripcionControl>
}
