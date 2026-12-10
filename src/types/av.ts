// US-12 / TS-03: contrato audiovisual de backend-realtime (commit 2821934, src/Salas/Domain/contratoAv.ts).
// Es la misma forma que viaja por Socket.IO: no se agregan ni se renombran campos.
export type EstadoDispositivo = 'activo' | 'inactivo' | 'no-disponible'
export type Medios = { camara: EstadoDispositivo; microfono: EstadoDispositivo; presentando?: boolean }
export type ParticipanteAv = { participanteId: string; conexionAvId: string; nombre: string; esAnfitrion: boolean; avatar?: string; medios: Medios }
export type ParAv = { parId: string; remotoAvId: string; iniciadorAvId: string }
export type EstadoSalaAv = { salaId: string; paraAvId: string; revision: number; participantes: ParticipanteAv[]; pares: ParAv[] }

export type CandidatoIce = { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null; usernameFragment?: string | null }
export type Senal = { type: 'offer' | 'answer'; sdp: string } | { type: 'candidate'; candidate: CandidatoIce }
export type EnviarSenal = { salaId: string; conexionAvId: string; destinoAvId: string; parId: string; secuencia: number; senal: Senal }
// Quien recibe no ve «conexionAvId»: el servidor deriva «origenAvId» del socket emisor.
export type RecibirSenal = { salaId: string; origenAvId: string; destinoAvId: string; parId: string; secuencia: number; senal: Senal }
export type AcuseDestinoSenal = { recibida: true }
export type ConfirmacionSenal = { aceptada: true; recibida: true }

export type ServidorIce = { urls: string[]; username?: string; credential?: string }
// Llega solo en el acuse privado de «av:iniciar». No se guarda ni se muestra en consola.
export type ConfiguracionIce = { modo: 'solo-stun' | 'stun-turn'; iceServers: ServidorIce[]; expiraEn?: string; autenticacion?: 'estatica' }

export const CODIGOS_AV = [
  'AUTENTICACION_REQUERIDA', 'SESION_EXPIRADA', 'FUERA_DE_SALA', 'SALA_NO_DISPONIBLE', 'AV_YA_ACTIVO', 'SALA_AV_LLENA',
  'CONEXION_OBSOLETA', 'DESTINO_NO_DISPONIBLE', 'SENAL_INVALIDA', 'ENTREGA_NO_CONFIRMADA', 'LIMITE_EXCEDIDO', 'ICE_NO_DISPONIBLE', 'ERROR_INTERNO',
] as const
export type CodigoAv = (typeof CODIGOS_AV)[number]
export type Acuse<T> = { ok: true; data: T } | { ok: false; codigo: CodigoAv; error: string }

export type IniciarAv = { salaId: string; medios: Medios }
export type InicioAv = { conexionAvId: string; estado: EstadoSalaAv; ice: ConfiguracionIce }
export type AvFinalizado = { salaId: string; conexionAvId: string; motivo: 'sesion-expirada' | 'sala-eliminada' }
