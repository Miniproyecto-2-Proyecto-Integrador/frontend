import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { capturarMedios, textoProblemasMedios, detenerFlujo } = await import('../src/services/medios.ts')

const pista = kind => ({ kind, detenida: false, stop() { this.detenida = true } })
const flujo = (...pistas) => ({ getTracks: () => pistas, getAudioTracks: () => pistas.filter(p => p.kind === 'audio'), getVideoTracks: () => pistas.filter(p => p.kind === 'video') })
const error = name => Object.assign(new Error(name), { name })
const crearFlujo = pistas => flujo(...pistas)
function dispositivos(respuestas) {
  const llamadas = []
  return { llamadas, getUserMedia: async restricciones => {
    llamadas.push(restricciones)
    const r = respuestas[llamadas.length - 1]
    if (r instanceof Error) throw r
    return r
  } }
}

test('con permiso se captura todo en una sola petición', async () => {
  const f = flujo(pista('audio'), pista('video')); const d = dispositivos([f])
  const r = await capturarMedios(d, crearFlujo)
  assert.equal(r.flujo, f); assert.deepEqual(r.medios, { camara: 'activo', microfono: 'activo' }); assert.deepEqual(r.problemas, {})
  assert.equal(d.llamadas.length, 1); assert.equal(d.llamadas[0].audio, true)
})
test('permiso denegado: no se vuelve a preguntar y se explica cómo habilitarlo sin perder el chat', async () => {
  const d = dispositivos([error('NotAllowedError')])
  const r = await capturarMedios(d, crearFlujo)
  assert.equal(r.flujo, null); assert.deepEqual(r.medios, { camara: 'no-disponible', microfono: 'no-disponible' })
  assert.equal(d.llamadas.length, 1)
  const texto = textoProblemasMedios(r.problemas)
  assert.match(texto, /candado/); assert.match(texto, /Reintentar/); assert.match(texto, /chat/)
})
test('sin cámara se captura solo el micrófono', async () => {
  const audio = pista('audio')
  const d = dispositivos([error('NotFoundError'), flujo(audio), error('NotFoundError')])
  const r = await capturarMedios(d, crearFlujo)
  assert.deepEqual(r.medios, { camara: 'no-disponible', microfono: 'activo' }); assert.deepEqual(r.problemas, { camara: 'sin-dispositivo' })
  assert.deepEqual(r.flujo.getTracks(), [audio])
})
test('cámara ocupada y micrófono disponible', async () => {
  const d = dispositivos([error('NotReadableError'), flujo(pista('audio')), error('NotReadableError')])
  const r = await capturarMedios(d, crearFlujo)
  assert.deepEqual(r.problemas, { camara: 'ocupado' }); assert.match(textoProblemasMedios(r.problemas), /otra aplicación/)
})
test('sin ningún dispositivo no hay flujo pero la sala sigue disponible', async () => {
  const d = dispositivos([error('NotFoundError'), error('NotFoundError'), error('NotFoundError')])
  const r = await capturarMedios(d, crearFlujo)
  assert.equal(r.flujo, null); assert.deepEqual(r.medios, { camara: 'no-disponible', microfono: 'no-disponible' })
})
test('sin contexto seguro el navegador no ofrece dispositivos', async () => {
  const r = await capturarMedios(undefined, crearFlujo)
  assert.equal(r.flujo, null); assert.deepEqual(r.problemas, { camara: 'no-soportado', microfono: 'no-soportado' })
  assert.match(textoProblemasMedios(r.problemas), /conexión segura/)
})
test('detenerFlujo apaga todas las pistas y tolera un flujo nulo', () => {
  const a = pista('audio'); const v = pista('video')
  detenerFlujo(flujo(a, v)); detenerFlujo(null)
  assert.ok(a.detenida && v.detenida)
})
test('sin problemas no hay mensaje', () => assert.equal(textoProblemasMedios({}), ''))
