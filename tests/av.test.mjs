import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { leerAcuse, normalizarSenalSaliente, esEstadoSalaAv, esRecibirSenal, esInicioAv, combinarParticipantes, etiquetaCamara, etiquetaMicrofono, estadoDelRecuadro, describirRecuadro } = await import('../src/services/av.ts')
const { esParticipante } = await import('../src/services/chat.ts')

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const medios = { camara: 'activo', microfono: 'inactivo' }
const estado = (extra = {}) => ({
  salaId: 'Ab3_xY-9', paraAvId: uuid(1), revision: 1,
  participantes: [{ participanteId: 'p-ana', conexionAvId: uuid(1), nombre: 'ana', esAnfitrion: true, medios }, { participanteId: 'p-luis', conexionAvId: uuid(2), nombre: 'luis', esAnfitrion: false, medios }],
  pares: [{ parId: uuid(10), remotoAvId: uuid(2), iniciadorAvId: uuid(1) }], ...extra,
})
const sdp = 'v=0\r\ns=-\r\n'

test('acuses: éxito con datos válidos, error con código conocido y todo lo demás se rechaza', () => {
  const siempre = (d) => d !== undefined
  assert.deepEqual(leerAcuse({ ok: true, data: { detenido: true } }, siempre), { ok: true, data: { detenido: true } })
  assert.equal(leerAcuse({ ok: true }, siempre), null)
  assert.deepEqual(leerAcuse({ ok: false, codigo: 'ENTREGA_NO_CONFIRMADA', error: 'x' }, siempre), { ok: false, codigo: 'ENTREGA_NO_CONFIRMADA', error: 'x' })
  assert.equal(leerAcuse({ ok: false, codigo: 'INVENTADO', error: 'x' }, siempre), null)
  assert.equal(leerAcuse({ ok: false, error: 'sin código' }, siempre), null)
  assert.equal(leerAcuse('texto', siempre), null)
})
test('señales salientes: oferta, respuesta y candidato pasan normalizados', () => {
  assert.deepEqual(normalizarSenalSaliente({ type: 'offer', sdp, extra: 1 }), { type: 'offer', sdp })
  assert.deepEqual(normalizarSenalSaliente({ type: 'answer', sdp }), { type: 'answer', sdp })
  assert.deepEqual(normalizarSenalSaliente({ type: 'candidate', candidate: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMLineIndex: 0, sdpMid: '0' } }),
    { type: 'candidate', candidate: { candidate: 'candidate:1 1 udp 1 1.1.1.1 1 typ host', sdpMid: '0', sdpMLineIndex: 0 } })
  const nulos = normalizarSenalSaliente({ type: 'candidate', candidate: { candidate: 'candidate:2 1 udp 1 1.1.1.1 1 typ host', sdpMLineIndex: 1, sdpMid: undefined, usernameFragment: 'abc' } })
  assert.deepEqual(nulos.candidate, { candidate: 'candidate:2 1 udp 1 1.1.1.1 1 typ host', sdpMid: null, sdpMLineIndex: 1, usernameFragment: 'abc' })
})
test('señales salientes: renegociación, transceptores y datos incompletos se descartan', () => {
  assert.equal(normalizarSenalSaliente({ type: 'renegotiate', renegotiate: true }), null)
  assert.equal(normalizarSenalSaliente({ type: 'transceiverRequest', transceiverRequest: { kind: 'video' } }), null)
  assert.equal(normalizarSenalSaliente({ type: 'offer', sdp: '' }), null)
  assert.equal(normalizarSenalSaliente({ type: 'offer', sdp: 'no es sdp' }), null)
  assert.equal(normalizarSenalSaliente({ type: 'candidate', candidate: { candidate: 'x', sdpMid: null, sdpMLineIndex: null } }), null)
  assert.equal(normalizarSenalSaliente({ type: 'candidate', candidate: { candidate: 'candidate:1', sdpMid: null, sdpMLineIndex: null } }), null)
  assert.equal(normalizarSenalSaliente(null), null)
})
test('snapshot, alta y señales entrantes se validan con la forma del contrato', () => {
  assert.ok(esEstadoSalaAv(estado()))
  assert.ok(!esEstadoSalaAv(estado({ revision: '1' })))
  assert.ok(!esEstadoSalaAv(estado({ pares: [{ parId: 'x', remotoAvId: uuid(2), iniciadorAvId: uuid(1) }] })))
  assert.ok(esInicioAv({ conexionAvId: uuid(1), estado: estado(), ice: { modo: 'stun-turn', iceServers: [{ urls: ['stun:a.test:3478'] }], autenticacion: 'estatica' } }))
  assert.ok(!esInicioAv({ conexionAvId: uuid(1), estado: estado(), ice: { modo: 'otro', iceServers: [] } }))
  const base = { salaId: 'Ab3_xY-9', origenAvId: uuid(2), destinoAvId: uuid(1), parId: uuid(10), secuencia: 1, senal: { type: 'offer', sdp } }
  assert.ok(esRecibirSenal(base))
  assert.ok(!esRecibirSenal({ ...base, secuencia: 0 }))
  assert.ok(!esRecibirSenal({ ...base, senal: { type: 'offer', sdp, extra: true } }))
})
test('participantes: el participanteId es opcional y debe ser texto', () => {
  assert.ok(esParticipante({ nombre: 'ana', esAnfitrion: true }))
  assert.ok(esParticipante({ nombre: 'ana', esAnfitrion: true, participanteId: 'abc' }))
  assert.ok(!esParticipante({ nombre: 'ana', esAnfitrion: true, participanteId: 5 }))
})
test('la presencia es la lista base: quien no se unió conserva su recuadro y no tiene flujo', () => {
  const flujoLocal = { id: 'local' }; const flujoLuis = { id: 'luis' }
  const presencia = [{ nombre: 'ana', esAnfitrion: true, participanteId: 'p-ana' }, { nombre: 'luis', esAnfitrion: false, participanteId: 'p-luis' }, { nombre: 'eva', esAnfitrion: false, participanteId: 'p-eva' }]
  const vista = { estado: estado(), pares: [{ remotoAvId: uuid(2), estado: 'conectado', flujo: flujoLuis }] }
  const [ana, luis, eva] = combinarParticipantes(presencia, vista, flujoLocal, 'ana')
  assert.deepEqual([ana.esYo, ana.enAv, ana.flujo], [true, true, flujoLocal])
  assert.deepEqual([luis.esYo, luis.enAv, luis.flujo, luis.estadoPar], [false, true, flujoLuis, 'conectado'])
  assert.deepEqual([eva.enAv, eva.medios, eva.flujo, eva.estadoPar, eva.clave], [false, null, null, null, 'p-eva'])
})
test('sin llamada la lista queda como la presencia y «tú» se reconoce por nombre', () => {
  const r = combinarParticipantes([{ nombre: 'luis', esAnfitrion: true }, { nombre: 'ana', esAnfitrion: false }], null, null, 'ana')
  assert.deepEqual(r.map(x => [x.clave, x.esYo, x.enAv]), [['luis', false, false], ['ana', true, false]])
})
test('el flujo local solo se muestra si ya hay alta audiovisual', () => {
  const [ana] = combinarParticipantes([{ nombre: 'ana', esAnfitrion: true, participanteId: 'p-ana' }], { estado: null, pares: [] }, { id: 'local' }, 'ana')
  assert.equal(ana.flujo, null)
})
test('las etiquetas distinguen activo, apagado y no disponible', () => {
  assert.equal(etiquetaCamara('activo'), 'Cámara activa'); assert.equal(etiquetaCamara('inactivo'), 'Cámara apagada')
  assert.equal(etiquetaMicrofono('no-disponible'), 'Micrófono no disponible'); assert.equal(etiquetaMicrofono(undefined), 'Micrófono apagado')
})

const recuadro = (extra = {}) => ({ clave: 'p-luis', participante: { nombre: 'luis', esAnfitrion: false, participanteId: 'p-luis' }, esYo: false, enAv: true, medios, flujo: null, estadoPar: 'conectado', ...extra })
test('estado del recuadro: presente en la sala no es lo mismo que conectado a la llamada', () => {
  assert.equal(estadoDelRecuadro(recuadro()), 'conectado')
  assert.equal(estadoDelRecuadro(recuadro({ estadoPar: 'negociando' })), 'conectando')
  assert.equal(estadoDelRecuadro(recuadro({ estadoPar: null })), 'conectando')
  assert.equal(estadoDelRecuadro(recuadro({ estadoPar: 'fallido' })), 'fallido')
  assert.equal(estadoDelRecuadro(recuadro({ enAv: false, medios: null, estadoPar: null })), 'sin-llamada')
})
test('estado del recuadro propio: sigue la fase de mi llamada hasta que el servidor me incluye', () => {
  const yo = extra => recuadro({ esYo: true, estadoPar: null, ...extra })
  assert.equal(estadoDelRecuadro(yo()), 'conectado')
  assert.equal(estadoDelRecuadro(yo({ enAv: false }), 'conectando'), 'conectando')
  assert.equal(estadoDelRecuadro(yo({ enAv: false }), 'error'), 'fallido')
  assert.equal(estadoDelRecuadro(yo({ enAv: false }), 'apagado'), 'sin-llamada')
  assert.equal(estadoDelRecuadro(yo({ enAv: false })), 'sin-llamada')
})
test('descripción accesible: nombre, rol, cámara, micrófono y conexión', () => {
  assert.equal(describirRecuadro(recuadro({ medios: { camara: 'activo', microfono: 'inactivo' } }), 'conectado'), 'luis. Cámara activa. Micrófono apagado.')
  assert.equal(describirRecuadro(recuadro({ esYo: true, participante: { nombre: 'ana', esAnfitrion: true } }), 'conectado'), 'ana (tú), anfitrión. Cámara activa. Micrófono apagado.')
  assert.equal(describirRecuadro(recuadro({ medios: { camara: 'no-disponible', microfono: 'activo' } }), 'conectando'), 'luis. Cámara no disponible. Micrófono activo. Conectando.')
  assert.match(describirRecuadro(recuadro(), 'fallido'), /Sin conexión de cámara y micrófono\.$/)
  assert.equal(describirRecuadro(recuadro({ enAv: false, medios: null }), 'sin-llamada'), 'luis. Cámara apagada. Micrófono apagado. No está en la llamada.')
})
