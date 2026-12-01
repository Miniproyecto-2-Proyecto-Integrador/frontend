import type { VistaAv } from '../../services/realtime/audioVideo'
import { Button } from '../common/Button'
import { MensajeAviso, MensajeError } from '../common/Estados'

// US-12: mensajes del audio y video. Siempre aclaran que el chat sigue disponible; nunca bloquean la sala.
export function AvisosAv({ vista, aviso, capturando, onReintentar }: { vista: VistaAv; aviso: string; capturando: boolean; onReintentar: () => void }) {
  const fallidos = vista.pares.filter(p => p.estado === 'fallido').length
  const conectados = vista.pares.filter(p => p.estado === 'conectado').length
  const estado = capturando ? 'Pidiendo permiso para usar la cámara y el micrófono.'
    : vista.fase === 'conectando' ? 'Conectando la cámara y el micrófono.'
    : vista.fase === 'activo' ? (conectados > 0 ? 'Cámara y micrófono conectados.' : 'Cámara y micrófono listos. Esperando a otros participantes.')
    : ''
  return (
    <>
      <p role="status" className="sr-only">{estado}</p>
      {aviso && <MensajeAviso>{aviso}</MensajeAviso>}
      {vista.fase === 'conectando' && vista.mensaje && <MensajeAviso>{vista.mensaje}</MensajeAviso>}
      {vista.fase === 'error' && <MensajeError mensaje={`${vista.mensaje} Sigues en la sala y puedes usar el chat.`} onReintentar={onReintentar} />}
      {vista.fase === 'activo' && fallidos > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <MensajeAviso>
            {fallidos === 1 ? 'No pudimos conectar la cámara y el micrófono con un participante.' : `No pudimos conectar la cámara y el micrófono con ${fallidos} participantes.`} Puedes seguir usando el chat.
          </MensajeAviso>
          <Button variante="secundario" onClick={onReintentar}>Reintentar</Button>
        </div>
      )}
    </>
  )
}
