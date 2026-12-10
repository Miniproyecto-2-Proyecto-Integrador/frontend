import { CODIGOS_AV } from '../types/av'
import type { Acuse, AvFinalizado, CodigoAv, ConfiguracionIce, EstadoDispositivo, EstadoSalaAv, InicioAv, Medios, ParAv, ParticipanteAv, RecibirSenal, Senal } from '../types/av'
import type { Participante } from '../types/chat'
import type { FaseAv } from './realtime/audioVideo'

// US-12: validación de lo que llega por Socket.IO y adaptación de las señales de simple-peer al contrato del servidor.

const UUID_V4 = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const MAX_SDP = 65536
const MAX_CANDIDATO = 4096

export const idAvValido = (valor: unknown): valor is string => typeof valor === 'string' && UUID_V4.test(valor)
const texto = (valor: unknown): valor is string => typeof valor === 'string' && valor !== ''
const objeto = (valor: unknown): Record<string, unknown> | null =>
  valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null
const dispositivo = (valor: unknown): valor is EstadoDispositivo => valor === 'activo' || valor === 'inactivo' || valor === 'no-disponible'

export function esMedios(valor: unknown): valor is Medios {
  const m = objeto(valor)
  return !!m && dispositivo(m.camara) && dispositivo(m.microfono) && (m.presentando === undefined || typeof m.presentando === 'boolean')
}
const esParticipanteAv = (valor: unknown): valor is ParticipanteAv => {
  const p = objeto(valor)
  return !!p && texto(p.participanteId) && idAvValido(p.conexionAvId) && texto(p.nombre) && typeof p.esAnfitrion === 'boolean'
    && (p.avatar === undefined || typeof p.avatar === 'string') && esMedios(p.medios)
}
const esParAv = (valor: unknown): valor is ParAv => {
  const p = objeto(valor)
  return !!p && idAvValido(p.parId) && idAvValido(p.remotoAvId) && idAvValido(p.iniciadorAvId)
}
export function esEstadoSalaAv(valor: unknown): valor is EstadoSalaAv {
  const e = objeto(valor)
  return !!e && texto(e.salaId) && idAvValido(e.paraAvId) && typeof e.revision === 'number' && Number.isSafeInteger(e.revision)
    && Array.isArray(e.participantes) && e.participantes.every(esParticipanteAv) && Array.isArray(e.pares) && e.pares.every(esParAv)
}
function esConfiguracionIce(valor: unknown): valor is ConfiguracionIce {
  const c = objeto(valor)
  return !!c && (c.modo === 'solo-stun' || c.modo === 'stun-turn') && Array.isArray(c.iceServers) && c.iceServers.length > 0
    && c.iceServers.every(s => { const o = objeto(s); return !!o && Array.isArray(o.urls) && o.urls.length > 0 && o.urls.every(texto) })
}
export function esInicioAv(valor: unknown): valor is InicioAv {
  const i = objeto(valor)
  return !!i && idAvValido(i.conexionAvId) && esEstadoSalaAv(i.estado) && esConfiguracionIce(i.ice)
}
export const esAvFinalizado = (valor: unknown): valor is AvFinalizado => {
  const f = objeto(valor)
  return !!f && texto(f.salaId) && idAvValido(f.conexionAvId) && (f.motivo === 'sesion-expirada' || f.motivo === 'sala-eliminada')
}
export const esConfirmacionSenal = (valor: unknown): valor is { aceptada: true; recibida: true } => {
  const c = objeto(valor)
  return !!c && c.aceptada === true && c.recibida === true
}
export const esDetenido = (valor: unknown): valor is { detenido: true } => objeto(valor)?.detenido === true
export const esRevision = (valor: unknown): valor is { revision: number } => typeof objeto(valor)?.revision === 'number'

// Señal tal como la valida el servidor (leerSenal en contratoAv.ts): solo oferta, respuesta o candidato, sin campos extra.
export function esSenal(valor: unknown): valor is Senal {
  const s = objeto(valor)
  if (!s) return false
  if (s.type === 'offer' || s.type === 'answer') return Object.keys(s).every(k => k === 'type' || k === 'sdp') && texto(s.sdp) && s.sdp.length <= MAX_SDP && /^v=0\r?\n/.test(s.sdp)
  if (s.type !== 'candidate') return false
  const c = objeto(s.candidate)
  return Object.keys(s).every(k => k === 'type' || k === 'candidate') && !!c && texto(c.candidate) && c.candidate.length <= MAX_CANDIDATO && c.candidate.startsWith('candidate:')
    && (c.sdpMid === null || texto(c.sdpMid)) && (c.sdpMLineIndex === null || Number.isSafeInteger(c.sdpMLineIndex))
    && (c.sdpMid !== null || c.sdpMLineIndex !== null)
}
export function esRecibirSenal(valor: unknown): valor is RecibirSenal {
  const r = objeto(valor)
  return !!r && texto(r.salaId) && idAvValido(r.origenAvId) && idAvValido(r.destinoAvId) && idAvValido(r.parId)
    && typeof r.secuencia === 'number' && Number.isSafeInteger(r.secuencia) && r.secuencia > 0 && esSenal(r.senal)
}

// Lee un acuse del servidor. Devuelve null si no tiene la forma del contrato.
export function leerAcuse<T>(valor: unknown, validar: (datos: unknown) => datos is T): Acuse<T> | null {
  const a = objeto(valor)
  if (!a) return null
  if (a.ok === true) return validar(a.data) ? { ok: true, data: a.data } : null
  if (a.ok === false && texto(a.error) && CODIGOS_AV.includes(a.codigo as CodigoAv)) return { ok: false, codigo: a.codigo as CodigoAv, error: a.error }
  return null
}

// simple-peer emite objetos que el servidor no admite (renegociación, solicitud de transceptores). Aquí solo pasa lo que el
// contrato acepta, con los campos normalizados; todo lo demás se descarta.
export function normalizarSenalSaliente(dato: unknown): Senal | null {
  const d = objeto(dato)
  if (!d) return null
  if ((d.type === 'offer' || d.type === 'answer') && typeof d.sdp === 'string') {
    const senal: Senal = { type: d.type, sdp: d.sdp }
    return esSenal(senal) ? senal : null
  }
  const c = d.type === 'candidate' ? objeto(d.candidate) : null
  if (!c || typeof c.candidate !== 'string') return null
  const senal: Senal = {
    type: 'candidate',
    candidate: {
      candidate: c.candidate,
      sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid : null,
      sdpMLineIndex: typeof c.sdpMLineIndex === 'number' ? c.sdpMLineIndex : null,
      ...(typeof c.usernameFragment === 'string' && c.usernameFragment !== '' && { usernameFragment: c.usernameFragment }),
    },
  }
  return esSenal(senal) ? senal : null
}

export const etiquetaCamara = (estado?: EstadoDispositivo) =>
  estado === 'activo' ? 'Cámara activa' : estado === 'no-disponible' ? 'Cámara no disponible' : 'Cámara apagada'
export const etiquetaMicrofono = (estado?: EstadoDispositivo) =>
  estado === 'activo' ? 'Micrófono activo' : estado === 'no-disponible' ? 'Micrófono no disponible' : 'Micrófono apagado'

// Un flujo con pista de video viva no significa que la persona esté mostrando cámara: se exige también el estado declarado.
export const tieneVideo = (flujo: MediaStream | null) => !!flujo?.getVideoTracks().some(p => p.readyState === 'live')

export type EstadoParVista = 'negociando' | 'conectado' | 'fallido'
export type VistaCombinable = { estado: EstadoSalaAv | null; pares: { remotoAvId: string; estado: EstadoParVista; flujo: MediaStream | null }[] }
export type Recuadro = {
  clave: string
  participante: Participante
  esYo: boolean
  enAv: boolean
  medios: Medios | null
  flujo: MediaStream | null
  estadoPar: EstadoParVista | null
}

// La lista base es la presencia de la sala; el estado audiovisual se enlaza por «participanteId».
// Quien está en la sala sin alta audiovisual conserva su recuadro (con avatar) y no tiene flujo.
export function combinarParticipantes(
  participantes: Participante[], vista: VistaCombinable | null, flujoLocal: MediaStream | null, miNombre?: string,
): Recuadro[] {
  const estado = vista?.estado ?? null
  const porId = new Map((estado?.participantes ?? []).map(p => [p.participanteId, p]))
  const yo = estado?.participantes.find(p => p.conexionAvId === estado.paraAvId)
  return participantes.map(participante => {
    const av = participante.participanteId ? porId.get(participante.participanteId) : undefined
    const esYo = yo && participante.participanteId ? participante.participanteId === yo.participanteId : participante.nombre === miNombre
    const par = av && !esYo ? vista?.pares.find(p => p.remotoAvId === av.conexionAvId) : undefined
    return {
      clave: participante.participanteId ?? participante.nombre, participante, esYo, enAv: !!av,
      medios: av?.medios ?? null, flujo: esYo ? (av ? flujoLocal : null) : (par?.flujo ?? null), estadoPar: par?.estado ?? null,
    }
  })
}

// US-09: lo que se sabe de la conexión de audio y video con quien aparece en un recuadro. Es distinto de estar presente en la sala:
// alguien puede estar en la sala (y en el chat) sin llamada, o con la llamada todavía conectando o caída.
export type EstadoRecuadro = 'sin-llamada' | 'conectando' | 'conectado' | 'fallido'
export function estadoDelRecuadro(r: Recuadro, fase: FaseAv = 'apagado'): EstadoRecuadro {
  if (r.esYo) return r.enAv ? 'conectado' : fase === 'conectando' ? 'conectando' : fase === 'error' ? 'fallido' : 'sin-llamada'
  if (!r.enAv) return 'sin-llamada'
  return r.estadoPar === 'conectado' ? 'conectado' : r.estadoPar === 'fallido' ? 'fallido' : 'conectando'
}

// Texto para el lector de pantalla: quién es y el estado de su cámara, su micrófono y su conexión. Los íconos y chips del recuadro
// son solo visuales; esta es la única descripción que se lee.
export function describirRecuadro(r: Recuadro, estado: EstadoRecuadro): string {
  const { participante: p } = r
  const quien = `${p.nombre}${r.esYo ? ' (tú)' : ''}${p.esAnfitrion ? ', anfitrión' : ''}.`
  const conexion = estado === 'conectando' ? ' Conectando.' : estado === 'fallido' ? ' Sin conexión de cámara y micrófono.' : estado === 'sin-llamada' ? ' No está en la llamada.' : ''
  return `${quien} ${etiquetaCamara(r.medios?.camara)}. ${etiquetaMicrofono(r.medios?.microfono)}.${conexion}`
}

export type Presentacion = {
  conexionAvId: string
  nombre: string
  propia: boolean
  flujo: MediaStream | null
}

export function listarPresentaciones(vista: VistaCombinable, flujoLocal: MediaStream | null): Presentacion[] {
  const estado = vista.estado
  if (!estado) return []
  return estado.participantes.flatMap(({ conexionAvId, nombre, medios }) => {
    const propia = conexionAvId === estado.paraAvId
    if (!(propia ? flujoLocal : medios.presentando)) return []
    const flujo = propia ? flujoLocal : vista.pares.find(par => par.remotoAvId === conexionAvId)?.flujo ?? null
    return [{ conexionAvId, nombre, propia, flujo }]
  })
}
