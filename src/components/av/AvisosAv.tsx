import { LoaderCircle } from 'lucide-react'
import type { VistaAv } from '../../services/realtime/audioVideo'
import { Button } from '../common/Button'
import { MensajeAviso, MensajeError, MensajeExito, MensajeTemporal } from '../common/Estados'

// US-12: mensajes del audio y video. Siempre aclaran que el chat sigue disponible; nunca bloquean la sala.
export function AvisosAv({ vista, aviso, anuncio, capturando, onReintentar, onReintentarMedios }: {
  vista: VistaAv; aviso: string; anuncio: string; capturando: { camara: boolean; microfono: boolean }; onReintentar: () => void; onReintentarMedios: () => void
}) {
  const fallidos = vista.pares.filter(p => p.estado === 'fallido').length
  const conectados = vista.pares.filter(p => p.estado === 'conectado').length
  // Lo último que hizo la persona (activar o apagar) se anuncia; si no, el estado de la conexión.
  const pidiendoPermiso = capturando.camara || capturando.microfono
  const camaraActivada = anuncio === 'Cámara activada.'
  const solicitud = capturando.camara && capturando.microfono ? 'Pidiendo permiso para la cámara y el micrófono…'
    : capturando.camara ? 'Pidiendo permiso para la cámara…' : 'Pidiendo permiso para el micrófono…'
  const estado = pidiendoPermiso || camaraActivada ? ''
    : anuncio ? anuncio
    : vista.fase === 'conectando' ? 'Conectando con los demás participantes.'
    : vista.fase === 'activo' ? (conectados > 0 ? 'Conectado: puedes ver y oír a quien active cámara o micrófono.' : 'Conectado. Esperando a otros participantes.')
    : ''
  return (
    <>
      <p role="status" className="sr-only">{estado}</p>
      {pidiendoPermiso && <div role="status" className="flex shrink-0 items-start gap-3 rounded-2xl bg-aviso-fondo p-3 text-aviso">
        <LoaderCircle aria-hidden="true" size={24} className="shrink-0 motion-safe:animate-spin" />
        <div><p className="font-bold">{solicitud}</p>
          <p>Elige «Permitir» en la ventana del navegador. Mientras tanto puedes usar el chat.</p>
        </div>
      </div>}
      {camaraActivada && <MensajeExito>{anuncio}</MensajeExito>}
      {aviso && <MensajeTemporal key={aviso}><MensajeAviso>{aviso}</MensajeAviso></MensajeTemporal>}
      {vista.mediosSinConfirmar && <MensajeTemporal key="medios-sin-confirmar">
        <div className="flex flex-wrap items-center gap-2">
          <MensajeAviso>No pudimos confirmar el estado de tus medios para los demás participantes.</MensajeAviso>
          <Button variante="secundario" onClick={onReintentarMedios}>Volver a sincronizar</Button>
        </div>
      </MensajeTemporal>}
      {vista.fase === 'conectando' && vista.mensaje && <MensajeAviso>{vista.mensaje}</MensajeAviso>}
      {vista.fase === 'error' && <MensajeTemporal key={vista.mensaje}><MensajeError mensaje={`${vista.mensaje} Tu cámara y tu micrófono quedaron apagados. Sigues en la sala y puedes usar el chat.`} onReintentar={onReintentar} /></MensajeTemporal>}
      {vista.fase === 'activo' && fallidos > 0 && (
        <MensajeTemporal key={`participantes-fallidos-${fallidos}`}>
        <div className="flex flex-wrap items-center gap-3">
          <MensajeAviso>
            {fallidos === 1 ? 'No pudimos conectar con un participante.' : `No pudimos conectar con ${fallidos} participantes.`} Puedes seguir usando el chat.
          </MensajeAviso>
          <Button variante="secundario" onClick={onReintentar}>Reintentar</Button>
        </div>
        </MensajeTemporal>
      )}
    </>
  )
}
