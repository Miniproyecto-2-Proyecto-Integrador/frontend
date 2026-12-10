import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { capturarDispositivo, crearPistasMarcador, textoProblemasMedios } = await import('../src/services/medios.ts')

const pista = kind => ({ kind, detenida: false, stop() { this.detenida = true } })
const flujo = (...pistas) => ({ getTracks: () => pistas, getAudioTracks: () => pistas.filter(p => p.kind === 'audio'), getVideoTracks: () => pistas.filter(p => p.kind === 'video') })
const error = name => Object.assign(new Error(name), { name })
const dispositivos = respuesta => {
  const llamadas = []
  return { llamadas, getUserMedia: async restricciones => { llamadas.push(restricciones); if (respuesta instanceof Error) throw respuesta; return respuesta } }
}

test('la cámara se pide sola: solo video, sin tocar el micrófono', async () => {
  const video = pista('video'); const d = dispositivos(flujo(video))
  const r = await capturarDispositivo('camara', d)
  assert.equal(r.pista, video)
  assert.equal(d.llamadas.length, 1); assert.ok(d.llamadas[0].video); assert.equal(d.llamadas[0].audio, undefined)
})
test('el micrófono se pide solo: solo audio, sin tocar la cámara', async () => {
  const audio = pista('audio'); const d = dispositivos(flujo(audio))
  const r = await capturarDispositivo('microfono', d)
  assert.equal(r.pista, audio)
  assert.deepEqual(d.llamadas, [{ audio: true }])
})
test('cada error del navegador se traduce a un problema entendible', async () => {
  const casos = { NotAllowedError: 'permiso', SecurityError: 'permiso', NotFoundError: 'sin-dispositivo', OverconstrainedError: 'sin-dispositivo', NotReadableError: 'ocupado', AbortError: 'ocupado', OtroError: 'error' }
  for (const [nombre, problema] of Object.entries(casos)) {
    assert.deepEqual(await capturarDispositivo('camara', dispositivos(error(nombre))), { problema }, nombre)
  }
})
test('sin contexto seguro el navegador no ofrece dispositivos', async () => {
  assert.deepEqual(await capturarDispositivo('microfono', undefined), { problema: 'no-soportado' })
  assert.match(textoProblemasMedios({ microfono: 'no-soportado' }), /conexión segura/)
})
test('un flujo sin la pista pedida se descarta y se apagan sus pistas', async () => {
  const otra = pista('audio')
  assert.deepEqual(await capturarDispositivo('camara', dispositivos(flujo(otra))), { problema: 'error' })
  assert.ok(otra.detenida)
})
test('permiso denegado: se explica cómo habilitarlo y que la sala sigue disponible', () => {
  const texto = textoProblemasMedios({ camara: 'permiso' })
  assert.match(texto, /Cámara: el navegador no tiene permiso/); assert.match(texto, /candado/); assert.match(texto, /ver a los demás/); assert.match(texto, /chat/)
  assert.doesNotMatch(texto, /Micrófono/)
})
test('sin problemas no hay mensaje', () => assert.equal(textoProblemasMedios({}), ''))

test('las pistas marcador ocupan el lugar de cámara y micrófono y se liberan juntas', () => {
  const video = pista('video'); const audio = pista('audio'); let cerrado = false
  const m = crearPistasMarcador(() => video, () => ({ pista: audio, cerrar: () => { cerrado = true } }))
  assert.equal(m.camara, video); assert.equal(m.microfono, audio)
  m.liberar()
  assert.ok(video.detenida && audio.detenida && cerrado)
})
test('si el navegador no puede crear una pista vacía, ese dispositivo queda sin marcador', () => {
  const audio = pista('audio')
  const m = crearPistasMarcador(() => { throw new Error('sin captureStream') }, () => ({ pista: audio, cerrar: () => undefined }))
  assert.equal(m.camara, null); assert.equal(m.microfono, audio)
  const sinAudio = crearPistasMarcador(() => pista('video'), () => { throw new Error('sin AudioContext') })
  assert.equal(sinAudio.microfono, null); sinAudio.liberar()
})

test('la pantalla solicita solo video y libera cualquier pista sobrante', async () => {
  const { capturarPantalla } = await import('../src/services/medios.ts')
  const pantalla = { readyState: 'live' }
  let liberada = false
  const audio = { stop: () => { liberada = true } }
  const resultado = await capturarPantalla({ getDisplayMedia: opciones => {
    assert.deepEqual(opciones, { video: true, audio: false })
    return { getVideoTracks: () => [pantalla], getTracks: () => [audio, pantalla] }
  } })
  assert.deepEqual(resultado, { pista: pantalla })
  assert.equal(liberada, true)
})

test('captura incompatible, cancelada y bloqueada tienen resultados distintos', async () => {
  const { capturarPantalla } = await import('../src/services/medios.ts')
  assert.match((await capturarPantalla({})).error, /no permite/)
  const rechazar = nombre => ({ getDisplayMedia: async () => { throw new DOMException('', nombre) } })
  assert.deepEqual(await capturarPantalla(rechazar('NotAllowedError')), { cancelada: true })
  assert.match((await capturarPantalla(rechazar('SecurityError'))).error, /permisos/)
})
