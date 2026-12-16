import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { crearControladorAv } = await import('../src/services/realtime/audioVideo.ts')

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const SALA = 'Ab3_xY-9'; const YO = uuid(1); const OTRO = uuid(2); const TERCERO = uuid(3)
const PAR1 = uuid(10); const PAR2 = uuid(11)
const medios = { camara: 'activo', microfono: 'activo' }
const sdp = 'v=0\r\ns=-\r\n'
const ice = { modo: 'stun-turn', iceServers: [{ urls: ['stun:a.test:3478'] }, { urls: ['turn:a.test:3478'], username: 'u', credential: 'c' }], autenticacion: 'estatica' }
const entradaAv = (id, n) => ({ participanteId: `p${n}`, conexionAvId: id, nombre: `n${n}`, esAnfitrion: n === 1, medios })
const snap = ({ revision = 1, paraAvId = YO, pares = [] } = {}) => ({
  salaId: SALA, paraAvId, revision, participantes: [entradaAv(YO, 1), entradaAv(OTRO, 2), entradaAv(TERCERO, 3)], pares,
})
const par = (parId, remotoAvId, iniciadorAvId) => ({ parId, remotoAvId, iniciadorAvId })
const ok = data => ({ ok: true, data })
const fallo = codigo => ({ ok: false, codigo, error: `error ${codigo}` })
const espera = (ms = 15) => new Promise(r => setTimeout(r, ms))

function socketFalso() {
  const manejadores = new Map()
  const s = {
    connected: true, emitidos: [], manejadores,
    on(e, f) { if (!manejadores.has(e)) manejadores.set(e, new Set()); manejadores.get(e).add(f) },
    off(e, f) { manejadores.get(e)?.delete(f) },
    emit(e, datos, ack) { s.emitidos.push({ e, datos, ack }) },
    recibir(e, ...a) { manejadores.get(e)?.forEach(f => f(...a)) },
    de: e => s.emitidos.filter(x => x.e === e),
  }
  return s
}
function peerFalso(opciones) {
  const m = new Map()
  const p = {
    opciones, destruido: false, senales: [],
    signal(d) { p.senales.push(d) }, destroy() { p.destruido = true },
    reemplazos: [], fallaReemplazo: false, replaceTrack(a, n, f) { if (p.fallaReemplazo) throw new Error('ERR_TRACK_NOT_ADDED'); p.reemplazos.push([a, n, f]) },
    on(e, f) { m.set(e, f) }, emitir(e, ...a) { m.get(e)?.(...a) },
  }
  return p
}
function iniciar(extra = {}) {
  const socket = socketFalso(); const vistas = []; const peers = []
  const ctrl = crearControladorAv({
    socket, salaId: SALA, crearPeer: o => { const p = peerFalso(o); peers.push(p); return p }, alCambiar: v => vistas.push(v),
    esperaAcuseMs: 25, esperaAltaMs: 25, esperaNegociacionMs: 1000, retardoReconstruccion: () => 0, ...extra,
  })
  return { socket, ctrl, peers, vistas, ultima: () => vistas.at(-1) }
}
// Deja la sesión lista: sala confirmada, alta aceptada con un par (iniciador: YO).
async function conAlta({ pares = [par(PAR1, OTRO, YO)], flujo = { id: 'local' }, opciones } = {}) {
  const t = iniciar(opciones)
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(flujo, medios)
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap({ pares }), ice }))
  await Promise.resolve()
  return t
}

test('no pide el alta hasta que la sala esté confirmada; entonces envía salaId y medios', async () => {
  const { ctrl, socket } = iniciar()
  ctrl.unirse(null, medios); await espera(1)
  assert.equal(socket.de('av:iniciar').length, 0)
  ctrl.alSalaConfirmada(); ctrl.alSalaConfirmada()
  assert.equal(socket.de('av:iniciar').length, 1)
  assert.deepEqual(socket.de('av:iniciar')[0].datos, { salaId: SALA, medios })
})
test('el alta crea un peer por par con el rol del contrato, el ICE del acuse y las pistas locales', async () => {
  const flujo = { id: 'local' }
  const { peers, ultima } = await conAlta({ pares: [par(PAR1, OTRO, YO), par(PAR2, TERCERO, TERCERO)], flujo })
  assert.equal(peers.length, 2)
  assert.deepEqual(peers.map(p => p.opciones.initiator), [true, false])
  assert.equal(peers[0].opciones.stream, flujo)
  assert.deepEqual(peers[0].opciones.config.iceServers, ice.iceServers)
  assert.equal(ultima().fase, 'activo'); assert.equal(ultima().pares.length, 2)
  assert.ok(!JSON.stringify(ultima()).includes('credential'), 'la vista no expone el ICE')
})
test('un snapshot que llega antes del acuse se concilia después; uno de otra generación se descarta', async () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  t.socket.recibir('av:estado-sala', snap({ revision: 2, paraAvId: uuid(99), pares: [par(PAR2, TERCERO, TERCERO)] }))
  t.socket.recibir('av:estado-sala', snap({ revision: 2, pares: [par(PAR1, OTRO, YO)] }))
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap({ revision: 1 }), ice }))
  await espera(1)
  assert.deepEqual(t.ultima().pares.map(p => p.parId), [PAR1])
  assert.equal(t.peers.length, 1)
})
test('un snapshot sin alta en curso (recuperado de una generación anterior) se ignora', async () => {
  const t = iniciar()
  t.socket.recibir('av:estado-sala', snap({ pares: [par(PAR1, OTRO, YO)] }))
  assert.equal(t.peers.length, 0)
})
test('los snapshots posteriores crean y retiran pares sin recrear los existentes; una revisión menor se ignora', async () => {
  const t = await conAlta()
  const primero = t.peers[0]
  t.socket.recibir('av:estado-sala', snap({ revision: 2, pares: [par(PAR1, OTRO, YO), par(PAR2, TERCERO, TERCERO)] }))
  assert.equal(t.peers.length, 2); assert.equal(primero.destruido, false)
  t.socket.recibir('av:estado-sala', snap({ revision: 1, pares: [] }))
  assert.equal(t.peers[1].destruido, false)
  t.socket.recibir('av:estado-sala', snap({ revision: 3, pares: [par(PAR2, TERCERO, TERCERO)] }))
  assert.equal(primero.destruido, true); assert.equal(t.peers[1].destruido, false)
  assert.deepEqual(t.ultima().pares.map(p => p.parId), [PAR2])
})
test('solo salen oferta, respuesta y candidato; la renegociación y una segunda oferta se descartan', async () => {
  const t = await conAlta(); const p = t.peers[0]
  p.emitir('signal', { type: 'offer', sdp })
  p.emitir('signal', { type: 'candidate', candidate: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMLineIndex: 0, sdpMid: '0' } })
  p.emitir('signal', { type: 'renegotiate', renegotiate: true })
  p.emitir('signal', { type: 'transceiverRequest', transceiverRequest: { kind: 'video' } })
  p.emitir('signal', { type: 'offer', sdp })
  p.emitir('signal', { type: 'answer', sdp }) // el iniciador no responde
  const enviadas = t.socket.de('av:senal')
  assert.equal(enviadas.length, 2)
  assert.deepEqual(enviadas.map(x => x.datos.secuencia), [1, 2])
  assert.deepEqual(enviadas[0].datos, { salaId: SALA, conexionAvId: YO, destinoAvId: OTRO, parId: PAR1, secuencia: 1, senal: { type: 'offer', sdp } })
  assert.deepEqual(enviadas[1].datos.senal.candidate, { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMid: '0', sdpMLineIndex: 0 })
})
test('quien recibe responde con answer una sola vez y nunca ofrece', async () => {
  const t = await conAlta({ pares: [par(PAR1, OTRO, OTRO)] }); const p = t.peers[0]
  p.emitir('signal', { type: 'offer', sdp }); p.emitir('signal', { type: 'answer', sdp }); p.emitir('signal', { type: 'answer', sdp })
  assert.deepEqual(t.socket.de('av:senal').map(x => x.datos.senal.type), ['answer'])
})
test('no hay más de 16 acuses en vuelo; al llegar uno se envía el siguiente y la secuencia sigue subiendo', async () => {
  const t = await conAlta(); const p = t.peers[0]
  for (let i = 0; i < 20; i++) p.emitir('signal', { type: 'candidate', candidate: { candidate: `candidate:${i} 1 udp 1 1.1.1.1 1 typ host`, sdpMLineIndex: 0, sdpMid: '0' } })
  assert.equal(t.socket.de('av:senal').length, 16)
  t.socket.de('av:senal')[0].ack(ok({ aceptada: true, recibida: true })); await espera(1)
  assert.equal(t.socket.de('av:senal').length, 17)
  assert.equal(t.socket.de('av:senal')[16].datos.secuencia, 17)
})
test('una señal entrante del par correcto se aplica al peer y se confirma con { recibida: true }', async () => {
  const t = await conAlta({ pares: [par(PAR1, OTRO, OTRO)] })
  const acuses = []; const ack = r => acuses.push(r)
  const msg = (secuencia, senal = { type: 'offer', sdp }, origenAvId = OTRO) => ({ salaId: SALA, origenAvId, destinoAvId: YO, parId: PAR1, secuencia, senal })
  t.socket.recibir('av:senal', msg(1), ack)
  assert.deepEqual(acuses, [{ recibida: true }]); assert.deepEqual(t.peers[0].senales, [{ type: 'offer', sdp }])
  t.socket.recibir('av:senal', msg(1), ack) // secuencia repetida: no se vuelve a aplicar
  t.socket.recibir('av:senal', msg(2, undefined, TERCERO), ack) // origen que no pertenece al par: no se confirma
  assert.equal(t.peers[0].senales.length, 1); assert.equal(acuses.length, 2)
  t.socket.recibir('av:senal', { ...msg(3), destinoAvId: uuid(77) }, ack) // otra generación: ni se aplica ni se confirma
  assert.equal(acuses.length, 2)
})
test('señales que llegan antes del par se confirman y se aplican al crearlo, primero el SDP y luego los candidatos', async () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  const acuses = []; const ack = r => acuses.push(r)
  const candidato = { type: 'candidate', candidate: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMid: '0', sdpMLineIndex: 0 } }
  t.socket.recibir('av:senal', { salaId: SALA, origenAvId: OTRO, destinoAvId: YO, parId: PAR1, secuencia: 2, senal: candidato }, ack)
  t.socket.recibir('av:senal', { salaId: SALA, origenAvId: OTRO, destinoAvId: YO, parId: PAR1, secuencia: 1, senal: { type: 'offer', sdp } }, ack)
  assert.equal(acuses.length, 2)
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap({ pares: [par(PAR1, OTRO, OTRO)] }), ice }))
  await espera(1)
  // Aunque el candidato llegó primero, al crear el par se aplica antes el SDP.
  assert.deepEqual(t.peers[0].senales.map(x => x.type), ['offer', 'candidate'])
})
test('la cola de señales previas está acotada y sin acuse cuando se llena', () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  let acusadas = 0
  for (let i = 1; i <= 20; i++) t.socket.recibir('av:senal', { salaId: SALA, origenAvId: OTRO, destinoAvId: YO, parId: PAR1, secuencia: i, senal: { type: 'candidate', candidate: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMid: '0', sdpMLineIndex: 0 } } }, () => { acusadas++ })
  assert.equal(acusadas, 16)
})
test('sin alta ni alta en curso las señales entrantes no se confirman', () => {
  const t = iniciar(); let acusadas = 0
  t.socket.recibir('av:senal', { salaId: SALA, origenAvId: OTRO, destinoAvId: YO, parId: PAR1, secuencia: 1, senal: { type: 'offer', sdp } }, () => { acusadas++ })
  assert.equal(acusadas, 0)
})
test('entrega no confirmada: destruye los pares, da de baja la sesión y reconstruye UNA vez', async () => {
  const t = await conAlta(); const p = t.peers[0]
  p.emitir('signal', { type: 'offer', sdp })
  t.socket.de('av:senal')[0].ack(fallo('ENTREGA_NO_CONFIRMADA')); await espera(15)
  assert.equal(p.destruido, true)
  assert.deepEqual(t.socket.de('av:detener')[0].datos, { salaId: SALA, conexionAvId: YO })
  assert.equal(t.socket.de('av:iniciar').length, 2)
  // El segundo intento también falla: ya no reintenta solo.
  t.socket.de('av:iniciar')[1].ack(ok({ conexionAvId: uuid(5), estado: snap({ paraAvId: uuid(5), pares: [par(PAR2, OTRO, uuid(5))] }), ice })); await espera(1)
  t.peers[1].emitir('signal', { type: 'offer', sdp })
  t.socket.de('av:senal')[1].ack(fallo('ENTREGA_NO_CONFIRMADA')); await espera(15)
  assert.equal(t.socket.de('av:iniciar').length, 2)
  assert.equal(t.ultima().fase, 'error')
})
test('sin acuse del servidor (plazo vencido) se trata como entrega no confirmada', async () => {
  const t = await conAlta(); t.peers[0].emitir('signal', { type: 'offer', sdp })
  await espera(60)
  assert.equal(t.peers[0].destruido, true); assert.equal(t.socket.de('av:iniciar').length, 2)
})
test('destino no disponible o señal inválida marcan el par como fallido sin reconstruir', async () => {
  const t = await conAlta({ pares: [par(PAR1, OTRO, YO), par(PAR2, TERCERO, YO)] })
  t.peers[0].emitir('signal', { type: 'offer', sdp }); t.peers[1].emitir('signal', { type: 'offer', sdp })
  t.socket.de('av:senal')[0].ack(fallo('DESTINO_NO_DISPONIBLE')); await espera(1)
  assert.deepEqual(t.ultima().pares.map(x => x.estado), ['fallido', 'negociando'])
  assert.equal(t.socket.de('av:iniciar').length, 1)
})
test('un par conectado que falla inicia recuperación y elimina los pares obsoletos', async () => {
  const t = await conAlta(); const p = t.peers[0]
  const flujo = { addEventListener() {}, removeEventListener() {} }
  p.emitir('connect'); p.emitir('stream', flujo)
  assert.deepEqual([t.ultima().pares[0].estado, t.ultima().pares[0].flujo], ['conectado', flujo])
  p.emitir('error', new Error('ICE failed'))
  assert.equal(t.ultima().fase, 'conectando'); assert.equal(t.ultima().pares.length, 0); assert.equal(t.socket.de('av:detener').length, 1); t.ctrl.destruir()
})
test('un par que agota su plazo reconstruye una sola vez', async () => {
  const t = iniciar({ esperaNegociacionMs: 10 })
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap({ pares: [par(PAR1, OTRO, YO)] }), ice }))
  await espera(40)
  assert.equal(t.socket.de('av:iniciar').length, 2); assert.equal(t.peers[0].destruido, true); t.ctrl.destruir()
})
test('al perder la conexión se destruyen los pares y no se emite nada; al reconfirmar la sala se pide un alta nueva', async () => {
  const t = await conAlta(); t.peers[0].emitir('signal', { type: 'offer', sdp })
  const antes = t.socket.emitidos.length
  t.socket.connected = false; t.ctrl.alPerderConexion()
  assert.equal(t.peers[0].destruido, true); assert.equal(t.socket.emitidos.length, antes)
  assert.equal(t.ultima().fase, 'conectando'); assert.equal(t.ultima().pares.length, 0)
  t.socket.de('av:senal')[0].ack(ok({ aceptada: true, recibida: true })) // respuesta tardía de la generación anterior: se descarta
  t.socket.connected = true; t.ctrl.alSalaConfirmada()
  assert.equal(t.socket.de('av:iniciar').length, 2)
})
test('la alta que respondió después de perder la conexión se da de baja si nadie la usa', async () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  t.ctrl.alPerderConexion()
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap(), ice })); await espera(1)
  assert.deepEqual(t.socket.de('av:detener')[0].datos, { salaId: SALA, conexionAvId: YO })
  assert.equal(t.peers.length, 0)
})
test('av:finalizado de la sesión actual la cierra; el de otra sesión se ignora', async () => {
  const t = await conAlta()
  t.socket.recibir('av:finalizado', { salaId: SALA, conexionAvId: uuid(77), motivo: 'sesion-expirada' })
  assert.equal(t.peers[0].destruido, false)
  t.socket.recibir('av:finalizado', { salaId: SALA, conexionAvId: YO, motivo: 'sesion-expirada' })
  assert.equal(t.peers[0].destruido, true); assert.deepEqual([t.ultima().fase, t.ultima().codigo], ['error', 'SESION_EXPIRADA'])
})
test('sala eliminada: la llamada queda apagada', async () => {
  const t = await conAlta()
  t.socket.recibir('av:finalizado', { salaId: SALA, conexionAvId: YO, motivo: 'sala-eliminada' })
  assert.equal(t.ultima().fase, 'apagado'); assert.equal(t.peers[0].destruido, true)
})
test('salir da de baja la sesión, destruye los pares y apaga la llamada', async () => {
  const t = await conAlta(); t.ctrl.salir()
  assert.deepEqual(t.socket.de('av:detener')[0].datos, { salaId: SALA, conexionAvId: YO })
  assert.equal(t.peers[0].destruido, true); assert.equal(t.ultima().fase, 'apagado')
  t.ctrl.alSalaConfirmada(); assert.equal(t.socket.de('av:iniciar').length, 1) // ya no quiere llamada: no vuelve a entrar
})
test('destruir quita los listeners, da de baja la sesión y no vuelve a notificar', async () => {
  const t = await conAlta(); const vistas = t.vistas.length
  t.ctrl.destruir()
  assert.ok([...t.socket.manejadores.values()].every(s => s.size === 0))
  assert.equal(t.socket.de('av:detener').length, 1); assert.equal(t.vistas.length, vistas)
  t.ctrl.destruir(); assert.equal(t.socket.de('av:detener').length, 1)
})
test('errores del alta: se muestra el mensaje y el código, sin reintentos automáticos', async () => {
  for (const codigo of ['AV_YA_ACTIVO', 'SALA_AV_LLENA', 'ICE_NO_DISPONIBLE', 'FUERA_DE_SALA']) {
    const t = iniciar()
    t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
    t.socket.de('av:iniciar')[0].ack(fallo(codigo)); await espera(15)
    assert.deepEqual([t.ultima().fase, t.ultima().codigo, t.ultima().mensaje], ['error', codigo, `error ${codigo}`])
    assert.equal(t.socket.de('av:iniciar').length, 1)
  }
})
test('un acuse con forma inesperada no deja la llamada a medias', async () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  t.socket.de('av:iniciar')[0].ack({ ok: true, data: { conexionAvId: 'no-uuid' } }); await espera(1)
  assert.equal(t.ultima().fase, 'error')
})
test('el reintento manual reconstruye con las mismas pistas', async () => {
  const flujo = { id: 'local' }
  const t = await conAlta({ flujo }); t.peers[0].emitir('error', new Error('x'))
  t.ctrl.reintentar()
  assert.equal(t.socket.de('av:detener').length, 1); assert.equal(t.socket.de('av:iniciar').length, 2)
  t.socket.de('av:iniciar')[1].ack(ok({ conexionAvId: uuid(6), estado: snap({ paraAvId: uuid(6), pares: [par(PAR2, OTRO, uuid(6))] }), ice })); await espera(1)
  assert.equal(t.peers[1].opciones.stream, flujo)
})
test('declararMedios publica el cambio con la sesión vigente', async () => {
  const t = await conAlta()
  t.ctrl.declararMedios({ camara: 'no-disponible', microfono: 'activo' })
  assert.deepEqual(t.socket.de('av:medios')[0].datos, { salaId: SALA, conexionAvId: YO, medios: { camara: 'no-disponible', microfono: 'activo' } })
})
test('si no se puede crear el peer (navegador sin WebRTC) se informa y se da de baja la sesión', async () => {
  const t = iniciar({ crearPeer: () => { throw new Error('sin RTCPeerConnection') } })
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse(null, medios)
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap({ pares: [par(PAR1, OTRO, YO)] }), ice })); await espera(1)
  assert.equal(t.ultima().fase, 'error'); assert.equal(t.socket.de('av:detener').length, 1)
})
test('reemplazarPista cambia la pista en los pares sanos con el flujo de envío, sin emitir nada al servidor', async () => {
  const flujo = { id: 'envio' }
  const t = await conAlta({ pares: [par(PAR1, OTRO, YO), par(PAR2, TERCERO, YO)], flujo })
  t.peers[1].emitir('signal', { type: 'offer', sdp }); t.socket.de('av:senal')[0].ack(fallo('DESTINO_NO_DISPONIBLE')); await espera(1) // par remoto ausente: se omite
  const antes = t.socket.emitidos.length
  assert.equal(t.ctrl.reemplazarPista('vieja', 'nueva'), true)
  assert.deepEqual(t.peers[0].reemplazos, [['vieja', 'nueva', flujo]]); assert.equal(t.peers[1].reemplazos.length, 0)
  assert.equal(t.socket.emitidos.length, antes)
})
test('reemplazarPista avisa si algún par no pudo y si no hay flujo de envío', async () => {
  const t = await conAlta(); t.peers[0].fallaReemplazo = true
  assert.equal(t.ctrl.reemplazarPista('a', 'b'), false)
  const sin = iniciar(); assert.equal(sin.ctrl.reemplazarPista('a', 'b'), false)
})
test('los medios que cambian mientras el alta estaba en vuelo se declaran al terminar', async () => {
  const t = iniciar()
  t.ctrl.alSalaConfirmada(); t.ctrl.unirse({ id: 'envio' }, { camara: 'inactivo', microfono: 'inactivo' })
  t.ctrl.declararMedios({ camara: 'inactivo', microfono: 'activo' }) // sin alta todavía: solo se recuerda
  assert.equal(t.socket.de('av:medios').length, 0)
  t.socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap(), ice })); await espera(1)
  assert.deepEqual(t.socket.de('av:medios')[0].datos, { salaId: SALA, conexionAvId: YO, medios: { camara: 'inactivo', microfono: 'activo' } })
})
test('si los medios no cambiaron durante el alta no se vuelven a declarar', async () => {
  const t = await conAlta()
  assert.equal(t.socket.de('av:medios').length, 0)
})

const camaraApagada = { ...medios, camara: 'inactivo' }
const ambosApagados = { ...camaraApagada, microfono: 'inactivo' }

test('un rechazo reintenta solo el último estado y conserva el par', async t => {
  const { socket, ctrl, peers } = await conAlta({ opciones: { retardoMedios: () => 0 } })
  t.after(() => ctrl.destruir())
  ctrl.declararMedios(camaraApagada)
  ctrl.declararMedios(ambosApagados)
  assert.equal(socket.de('av:medios').length, 1)
  socket.de('av:medios')[0].ack(fallo('LIMITE_EXCEDIDO'))
  await espera()
  assert.deepEqual(socket.de('av:medios')[1].datos.medios, ambosApagados)
  socket.de('av:medios')[1].ack(ok({ revision: 2 }))
  assert.equal(socket.de('av:iniciar').length, 1)
  assert.equal(peers[0].destruido, false)
})

test('el snapshot vigente confirma una declaración aunque se pierda el acuse', async t => {
  const { socket, ctrl, ultima } = await conAlta({ opciones: { retardoMedios: () => 0 } })
  t.after(() => ctrl.destruir())
  ctrl.declararMedios(camaraApagada)
  const actualizado = snap({ revision: 2, pares: [par(PAR1, OTRO, YO)] })
  actualizado.participantes[0].medios = camaraApagada
  socket.recibir('av:estado-sala', actualizado)
  await espera(60)
  assert.equal(socket.de('av:medios').length, 1)
  assert.equal(ultima().mediosSinConfirmar, false)
})

test('si vence el acuse se reintenta una vez y se permite volver a sincronizar', async t => {
  const plazoAcuse = 25
  const retardo = 10
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { socket, ctrl, ultima } = await conAlta({
    opciones: { esperaAcuseMs: plazoAcuse, retardoMedios: () => retardo },
  })
  t.after(() => ctrl.destruir())

  ctrl.declararMedios(camaraApagada)
  t.mock.timers.tick(plazoAcuse)
  await Promise.resolve() // El vencimiento resuelve el acuse y programa el reintento.
  assert.equal(socket.de('av:medios').length, 1)

  t.mock.timers.tick(retardo)
  assert.equal(socket.de('av:medios').length, 2)
  t.mock.timers.tick(plazoAcuse)
  await Promise.resolve()
  assert.equal(ultima().mediosSinConfirmar, true)
  t.mock.timers.tick(retardo)
  assert.equal(socket.de('av:medios').length, 2)

  ctrl.reintentarMedios()
  socket.de('av:medios')[2].ack(ok({ revision: 2 }))
  await Promise.resolve()
  assert.equal(ultima().mediosSinConfirmar, false)
})

test('una respuesta de la generación anterior no provoca otro envío tras perder conexión', async t => {
  const { socket, ctrl } = await conAlta({ opciones: { retardoMedios: () => 0 } })
  t.after(() => ctrl.destruir())
  ctrl.declararMedios(camaraApagada)
  ctrl.alPerderConexion()
  socket.de('av:medios')[0].ack(fallo('CONEXION_OBSOLETA'))
  await espera()
  assert.equal(socket.de('av:medios').length, 1)
  assert.equal(socket.de('av:detener').length, 0)
  assert.equal(socket.de('av:iniciar').length, 1)
})

test('reconcilia presentando al terminar el alta y conserva el campo al cambiar el micrófono', async t => {
  const { socket, ctrl } = iniciar()
  t.after(() => ctrl.destruir())
  ctrl.alSalaConfirmada()
  ctrl.unirse(null, medios)
  ctrl.declararMedios({ ...medios, presentando: true })
  socket.de('av:iniciar')[0].ack(ok({ conexionAvId: YO, estado: snap(), ice }))
  await Promise.resolve()
  assert.equal(socket.de('av:medios')[0].datos.medios.presentando, true)
  ctrl.declararMedios({ ...medios, microfono: 'inactivo', presentando: true })
  socket.de('av:medios')[0].ack(ok({ revision: 2 }))
  await Promise.resolve()
  assert.deepEqual(socket.de('av:medios')[1].datos.medios, { ...medios, microfono: 'inactivo', presentando: true })
  socket.de('av:medios')[1].ack(ok({ revision: 3 }))
})

for (const evento of ['error', 'close']) {
 test(`recupera ${evento} con identidad nueva, conserva pistas y descarta señales viejas`, async () => {
  const flujo = { id: 'audio-y-pantalla' }
  const t = await conAlta({ flujo, pares: [par(PAR1, OTRO, YO), par(PAR2, TERCERO, YO)] })
  t.peers[0].emitir('connect'); t.peers[1].emitir('connect')
  t.peers[0].emitir(evento); t.peers[0].emitir('close')
  await espera(5)
  assert.equal(t.socket.de('av:detener').length, 1)
  assert.ok(t.peers.every(p => p.destruido))
  const nueva = uuid(90), nuevoPar = uuid(91)
  t.socket.de('av:iniciar')[1].ack(ok({ conexionAvId: nueva, estado: snap({ paraAvId: nueva, pares: [par(nuevoPar, OTRO, nueva)] }), ice }))
  await espera(1)
  assert.equal(t.peers[2].opciones.stream, flujo)
  assert.equal(t.ultima().conexionAvId, nueva)
  let confirmada = false
  t.socket.recibir('av:senal', { salaId: SALA, origenAvId: OTRO, destinoAvId: YO, parId: PAR1, secuencia: 1, senal: { type: 'offer', sdp } }, () => { confirmada = true })
  assert.equal(confirmada, false)
  t.peers[2].emitir(evento); await espera(5)
  assert.equal(t.socket.de('av:iniciar').length, 2)
  assert.equal(t.ultima().fase, 'error')
  t.ctrl.destruir()
 })
}
test('una renegociación de un par conectado se resuelve con una sesión nueva', async () => {
 const t = await conAlta(); t.peers[0].emitir('connect')
 t.peers[0].emitir('signal', { type: 'renegotiate', renegotiate: true })
 await espera(5)
 assert.equal(t.socket.de('av:detener').length, 1)
 assert.equal(t.socket.de('av:iniciar').length, 2)
 t.ctrl.destruir()
})
test('retirar un par por snapshot no dispara una reconstrucción', async () => {
 const t = await conAlta(); t.peers[0].emitir('connect')
 t.socket.recibir('av:estado-sala', snap({ revision: 2, pares: [] }))
 t.peers[0].emitir('close'); await espera(5)
 assert.equal(t.socket.de('av:iniciar').length, 1)
 t.ctrl.destruir()
})
