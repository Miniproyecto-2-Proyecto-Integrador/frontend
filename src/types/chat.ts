// Forma de los mensajes y la presencia que entrega backend-realtime (chat:mensaje, sala:presencia)
// y backend-api (GET /api/salas/:id/mensajes). El frontend no inventa datos: solo los muestra.
export type Mensaje = { id: string; salaId: string; autor: string; texto: string; creadoEn: string; esPropio: boolean }
// «participanteId» lo calcula el servidor (HMAC por sala y cuenta): enlaza la presencia con el estado audiovisual. No se guarda.
export type Participante = { nombre: string; esAnfitrion: boolean; avatar?: string; participanteId?: string }
export type CambioPresencia = { tipo: 'entro' | 'salio'; nombre: string }
