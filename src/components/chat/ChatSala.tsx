import { MessagesSquare, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { HistorialChat } from '../../hooks/useHistorialChat'
import type { EstadoConexion } from '../../services/realtime/salaTiempoReal'
import type { Mensaje } from '../../types/chat'
import { Button } from '../common/Button'
import { Chip } from '../common/Chip'
import { FormularioMensaje } from './FormularioMensaje'
import { ListaMensajes } from './ListaMensajes'

const estados: Record<EstadoConexion, string> = { conectando: 'Conectando…', conectada: 'Chat en vivo', 'sin-conexion': 'Sin conexión' }

// US-10: zona de chat de la sala (mensajes + campo para escribir). Los mensajes los entrega el servidor
// en tiempo real; aquí solo se muestran y se envían. US-11: el historial viene de la API.
// Diseño: panel lateral a toda la altura (como el chat de una videollamada); en pantallas chicas ocupa la mitad inferior de la sala.
export function ChatSala({ mensajes, estado, enviar, historial, abierto = true, cerrar }: {
  mensajes: Mensaje[]; estado: EstadoConexion; enviar: (texto: string) => Promise<unknown>; historial: HistorialChat
  abierto?: boolean; cerrar?: () => void
}) {
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (abierto) boton.current?.focus() }, [abierto])
  return <section id="panel-chat" hidden={!abierto} aria-labelledby="titulo-chat"
    onKeyDown={evento => { if (evento.key === 'Escape' && cerrar) { evento.stopPropagation(); cerrar() } }} className="zona-clara flex h-full min-h-0 min-w-0 flex-col overflow-hidden rounded-3xl border border-borde-tarjeta bg-papel text-texto shadow-papel [&[hidden]]:hidden">
    <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-b border-borde-tarjeta px-3 py-1.5">
      <h2 id="titulo-chat" className="flex items-center gap-2 text-lg sm:text-xl"><MessagesSquare aria-hidden="true" size={22} className="shrink-0 text-primario" />Chat de la sala</h2>
      <div className="flex items-center gap-2">
        <Chip color={estado === 'conectada' ? 'hoja' : 'cafe'} compacto>{estados[estado]}</Chip>
        {cerrar && <Button ref={boton} variante="secundario" className="size-11 px-0!" aria-label="Cerrar chat" onClick={cerrar}>
          <X aria-hidden="true" size={20} className="shrink-0" />
        </Button>}
      </div>
    </div>
    <ListaMensajes mensajes={mensajes} historial={historial} />
    <FormularioMensaje enviar={enviar} />
  </section>
}
