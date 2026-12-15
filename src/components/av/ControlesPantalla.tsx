import { LoaderCircle, ScreenShare, ScreenShareOff, TriangleAlert } from 'lucide-react'
import type { Ref } from 'react'
import type { EstadoPantalla } from '../../services/gestorMedios'
import { Button } from '../common/Button'
import { MensajeAviso, MensajeTemporal } from '../common/Estados'
import { DescripcionControl } from './DescripcionControl'

export function ControlPantalla({ pantalla, bloqueo, iniciar, detener, botonRef }: {
  pantalla: EstadoPantalla; bloqueo?: string; iniciar: () => void; detener: () => void; botonRef?: Ref<HTMLButtonElement>
}) {
  const activa = pantalla.fase === 'activa'
  const pendiente = ['eligiendo', 'conectando', 'deteniendo'].includes(pantalla.fase)
  const deshabilitado = pendiente || (!activa && !!bloqueo)
  const Icono = pendiente ? LoaderCircle : activa ? ScreenShareOff : ScreenShare
  const ayuda = pendiente ? 'Espera a que termine la operación de pantalla.'
    : activa ? 'Deja de mostrar tu pantalla. Tu cámara vuelve si estaba encendida.' : bloqueo ?? 'Muestra tu pantalla a todos en la sala.'
  return <DescripcionControl texto={ayuda}>
    {descripcion => <Button {...descripcion} ref={botonRef} variante="secundario" aria-disabled={deshabilitado || undefined}
      className={`size-11 shrink-0 px-0 aria-disabled:cursor-not-allowed aria-disabled:border-deshabilitado aria-disabled:bg-deshabilitado aria-disabled:text-texto-suave aria-disabled:translate-y-0 aria-disabled:scale-100 ${activa ? 'bg-hoja-suave! hover:bg-hoja-suave!' : ''}`}
      onClick={() => { if (!deshabilitado) (activa ? detener : iniciar)() }}>
      <Icono aria-hidden="true" size={20} className={pendiente ? 'shrink-0 motion-safe:animate-spin' : 'shrink-0'} />
      <span className="sr-only">{activa ? 'Dejar de compartir' : 'Compartir pantalla'}</span>
    </Button>}
  </DescripcionControl>
}

export function AvisosPantalla({ pantalla, incompatibilidad, reintentar, restaurar, detener, bloqueo }: {
  pantalla: EstadoPantalla; incompatibilidad?: string; bloqueo?: string; reintentar: () => void; restaurar: () => void; detener: () => void
}) {
  return <>
    {incompatibilidad && <MensajeAviso>{incompatibilidad}</MensajeAviso>}
    <p role="status" className="sr-only">{pantalla.fase === 'cancelada' ? 'Selección de pantalla cancelada.' : ''}</p>
    {pantalla.fase === 'eligiendo' && <MensajeAviso>
      <strong>Elige qué compartir…</strong> Elige la pantalla, ventana o pestaña que quieres mostrar en la ventana del navegador.
    </MensajeAviso>}
    {pantalla.fase === 'conectando' && <MensajeAviso>Conectando la pantalla compartida…</MensajeAviso>}
    {pantalla.fase === 'deteniendo' && <MensajeAviso>Dejando de compartir la pantalla…</MensajeAviso>}
    {(pantalla.fase === 'error' || pantalla.fase === 'error-restauracion') && <MensajeTemporal key={`${pantalla.fase}-${pantalla.aviso}`}><div className="flex items-start gap-3 rounded-2xl bg-error-fondo p-3 text-error">
      <TriangleAlert aria-hidden="true" size={24} className="shrink-0" />
      <div>
        <div role="alert"><p className="font-bold">{pantalla.fase === 'error-restauracion' ? 'No se pudo restaurar el video' : 'No se pudo compartir tu pantalla'}</p><p>{pantalla.aviso}</p></div>
        {pantalla.fase === 'error-restauracion'
          ? <Button variante="secundario" className="mt-2" onClick={restaurar}>Reintentar la conexión</Button>
          : <Button variante="secundario" className="mt-2" disabled={!!bloqueo} onClick={reintentar}>Reintentar</Button>}
      </div>
    </div></MensajeTemporal>}
    {pantalla.fase === 'activa' && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-hoja-suave px-3 py-1.5 text-bosque">
      <div>
        <h2 className="text-lg">Estás presentando</h2>
        <p className="text-sm">Todos en la sala ven tu pantalla. Tu pantalla reemplaza tu cámara mientras presentas.</p>
      </div>
      <Button onClick={detener}><ScreenShareOff aria-hidden="true" size={20} />Dejar de compartir</Button>
    </div>}
  </>
}
