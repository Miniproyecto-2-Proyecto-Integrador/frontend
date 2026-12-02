import type { VistaAv } from '../../services/realtime/audioVideo'
import { Button } from '../common/Button'
import { MensajeAviso, MensajeError } from '../common/Estados'

// US-12: mensajes del audio y video. Siempre aclaran que el chat sigue disponible; nunca bloquean la sala.
export function AvisosAv({ vista, aviso, anuncio, capturando, onReintentar }: {
  vista: VistaAv; aviso: string; anuncio: string; capturando: { camara: boolean; microfono: boolean }; onReintentar: () => void
}) {
  const fallidos = vista.pares.filter(p => p.estado === 'fallido').length
  const conectados = vista.pares.filter(p => p.estado === 'conectado').length
  // Lo último que hizo la persona (activar o apagar) se anuncia; si no, el estado de la conexión.
  const estado = capturando.camara || capturando.microfono ? 'Pidiendo permiso para usar el dispositivo.'
    : anuncio ? anuncio
    : vista.fase === 'conectando' ? 'Conectando con los demás participantes.'
    : vista.fase === 'activo' ? (conectados > 0 ? 'Conectado: puedes ver y oír a quien active cámara o micrófono.' : 'Conectado. Esperando a otros participantes.')
    : ''
  return (
    <>
      <p role="status" className="sr-only">{estado}</p>
      {aviso && <MensajeAviso>{aviso}</MensajeAviso>}
      {vista.fase === 'conectando' && vista.mensaje && <MensajeAviso>{vista.mensaje}</MensajeAviso>}
      {vista.fase === 'error' && <MensajeError mensaje={`${vista.mensaje} Tu cámara y tu micrófono quedaron apagados. Sigues en la sala y puedes usar el chat.`} onReintentar={onReintentar} />}
      {vista.fase === 'activo' && fallidos > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <MensajeAviso>
            {fallidos === 1 ? 'No pudimos conectar con un participante.' : `No pudimos conectar con ${fallidos} participantes.`} Puedes seguir usando el chat.
          </MensajeAviso>
          <Button variante="secundario" onClick={onReintentar}>Reintentar</Button>
        </div>
      )}
    </>
  )
}
