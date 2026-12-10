import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { crearGestorMedios, ESTADO_LOCAL_INICIAL, MEDIOS_INACTIVOS } = await import('../src/services/gestorMedios.ts')

const pista = (kind, nombre) => {
  const escuchas = {}
  return { kind, nombre, readyState: 'live', detenida: false, stop() { this.detenida = true; this.readyState = 'ended' }, addEventListener(e, f) { escuchas[e] = f }, terminar() { this.readyState = 'ended'; escuchas.ended?.() } }
}
function montar({ marcadores = true, capturas = {}, reemplazar = true, capturarDisplay, reemplazarVideo } = {}) {
  const marcador = { camara: marcadores ? pista('video', 'marcador-video') : null, microfono: marcadores ? pista('audio', 'marcador-audio') : null }
  const envio = { pistas: new Set([marcador.camara, marcador.microfono].filter(Boolean)), addTrack(p) { this.pistas.add(p) }, removeTrack(p) { this.pistas.delete(p) } }
  const llamadas = { reemplazos: [], reintentos: 0, medios: [], video: [] }
  const controlador = {
    reemplazarPista: (a, n) => { llamadas.reemplazos.push([a.nombre, n.nombre]); return reemplazar },
    reemplazarVideo: async (a, n) => {
      llamadas.video.push([a.nombre, n.nombre])
      return reemplazarVideo ? reemplazarVideo(a, n) : true
    },
    reintentar: () => { llamadas.reintentos += 1 },
    declararMedios: m => llamadas.medios.push(m),
  }
  const estados = []
  const solicitudes = { camara: 0, microfono: 0 }
  const capturar = async tipo => {
    solicitudes[tipo] += 1
    const r = capturas[tipo]
    return typeof r === 'function' ? r() : r ?? { pista: pista(tipo === 'camara' ? 'video' : 'audio', `real-${tipo}`) }
  }
  const gestor = crearGestorMedios({ controlador, envio, marcador, alCambiar: e => estados.push(e), capturar, capturarDisplay, crearFlujo: pistas => ({ pistas }) })
  return { gestor, marcador, envio, llamadas, estados, solicitudes, ultimo: () => estados.at(-1) }
}

test('al empezar ambos dispositivos están apagados y sin vista previa', () => {
  assert.deepEqual(ESTADO_LOCAL_INICIAL.medios, MEDIOS_INACTIVOS)
  assert.equal(ESTADO_LOCAL_INICIAL.flujoLocal, null)
})
test('encender la cámara cambia solo su pista, la declara activa y muestra la vista previa', async () => {
  const t = montar()
  await t.gestor.alternar('camara')
  assert.deepEqual(t.llamadas.reemplazos, [['marcador-video', 'real-camara']])
  assert.deepEqual(t.ultimo().medios, { camara: 'activo', microfono: 'inactivo' })
  assert.deepEqual(t.llamadas.medios.at(-1), { camara: 'activo', microfono: 'inactivo' })
  assert.deepEqual([...t.envio.pistas].map(p => p.nombre).sort(), ['marcador-audio', 'real-camara'])
  assert.deepEqual(t.ultimo().flujoLocal.pistas.map(p => p.nombre), ['real-camara'])
  assert.equal(t.ultimo().anuncio, 'Cámara activada.'); assert.equal(t.llamadas.reintentos, 0)
})
test('cámara y micrófono son independientes: encender uno no toca el otro y apagar uno deja el otro encendido', async () => {
  const t = montar()
  await t.gestor.alternar('microfono'); await t.gestor.alternar('camara')
  assert.deepEqual(t.ultimo().medios, { camara: 'activo', microfono: 'activo' })
  t.gestor.alternar('camara'); await Promise.resolve()
  assert.deepEqual(t.ultimo().medios, { camara: 'inactivo', microfono: 'activo' })
  assert.deepEqual(t.ultimo().flujoLocal.pistas.map(p => p.nombre), ['real-microfono'])
  assert.equal(t.llamadas.reintentos, 0); assert.equal(t.solicitudes.microfono, 1)
})
test('apagar vuelve al marcador en los pares y apaga el dispositivo', async () => {
  const t = montar()
  await t.gestor.alternar('camara')
  const real = [...t.envio.pistas].find(p => p.nombre === 'real-camara')
  await t.gestor.alternar('camara')
  assert.deepEqual(t.llamadas.reemplazos.at(-1), ['real-camara', 'marcador-video'])
  assert.ok(real.detenida); assert.equal(t.ultimo().flujoLocal, null)
  assert.deepEqual(t.ultimo().medios, MEDIOS_INACTIVOS); assert.equal(t.ultimo().anuncio, 'Cámara apagada.')
  assert.ok([...t.envio.pistas].includes(t.marcador.camara))
})
test('se puede volver a encender después de apagar', async () => {
  const t = montar()
  await t.gestor.alternar('microfono'); await t.gestor.alternar('microfono'); await t.gestor.alternar('microfono')
  assert.equal(t.ultimo().medios.microfono, 'activo'); assert.equal(t.solicitudes.microfono, 2)
  assert.deepEqual(t.llamadas.reemplazos.at(-1), ['marcador-audio', 'real-microfono'])
})
test('permiso denegado: queda no disponible, se explica y el otro dispositivo no cambia', async () => {
  const t = montar({ capturas: { camara: { problema: 'permiso' } } })
  await t.gestor.alternar('microfono')
  await t.gestor.alternar('camara')
  assert.deepEqual(t.ultimo().medios, { camara: 'no-disponible', microfono: 'activo' })
  assert.match(t.ultimo().aviso, /Cámara: el navegador no tiene permiso/)
  assert.equal(t.llamadas.reemplazos.length, 1)
  await t.gestor.alternar('camara') // vuelve a intentar la captura
  assert.equal(t.solicitudes.camara, 2)
})
test('una segunda pulsación mientras se pide el permiso se ignora', async () => {
  let liberar
  const t = montar({ capturas: { camara: () => new Promise(r => { liberar = () => r({ pista: pista('video', 'real-camara') }) }) } })
  const primera = t.gestor.alternar('camara'); const segunda = t.gestor.alternar('camara')
  assert.equal(t.ultimo().capturando.camara, true)
  liberar(); await Promise.all([primera, segunda])
  assert.equal(t.solicitudes.camara, 1); assert.equal(t.ultimo().capturando.camara, false)
})
test('sin marcador no hay emisor: se reconstruye la sesión con la pista nueva', async () => {
  const t = montar({ marcadores: false })
  await t.gestor.alternar('camara')
  assert.equal(t.llamadas.reintentos, 1); assert.equal(t.llamadas.reemplazos.length, 0)
  assert.deepEqual([...t.envio.pistas].map(p => p.nombre), ['real-camara'])
})
test('si el cambio de pista falla en algún par se reconstruye la sesión', async () => {
  const t = montar({ reemplazar: false })
  await t.gestor.alternar('microfono')
  assert.equal(t.llamadas.reintentos, 1); assert.equal(t.ultimo().medios.microfono, 'activo')
})
test('una pista que termina sola vuelve al marcador y se declara no disponible', async () => {
  const t = montar()
  await t.gestor.alternar('camara')
  const real = [...t.envio.pistas].find(p => p.nombre === 'real-camara')
  real.terminar()
  assert.deepEqual(t.llamadas.reemplazos.at(-1), ['real-camara', 'marcador-video'])
  assert.equal(t.ultimo().medios.camara, 'no-disponible'); assert.match(t.ultimo().aviso, /dejó de estar disponible/)
  assert.equal(t.ultimo().flujoLocal, null)
})
test('liberar apaga todo, restaura los marcadores y declara ambos apagados sin tocar los pares', async () => {
  const t = montar()
  await t.gestor.alternar('camara'); await t.gestor.alternar('microfono')
  const reemplazos = t.llamadas.reemplazos.length
  t.gestor.liberar()
  assert.deepEqual(t.ultimo().medios, MEDIOS_INACTIVOS); assert.equal(t.ultimo().flujoLocal, null)
  assert.deepEqual([...t.envio.pistas].map(p => p.nombre).sort(), ['marcador-audio', 'marcador-video'])
  assert.equal(t.llamadas.reemplazos.length, reemplazos); assert.deepEqual(t.llamadas.medios.at(-1), MEDIOS_INACTIVOS)
})
test('destruir apaga los dispositivos y una captura que llega tarde se descarta', async () => {
  const t = montar()
  await t.gestor.alternar('microfono')
  const real = [...t.envio.pistas].find(p => p.nombre === 'real-microfono')
  let resolver; const tardia = pista('video', 'tardia')
  const t2 = montar({ capturas: { camara: () => new Promise(r => { resolver = r }) } })
  const espera = t2.gestor.alternar('camara')
  t.gestor.destruir(); t2.gestor.destruir()
  assert.ok(real.detenida)
  const antes = t2.estados.length
  resolver({ pista: tardia }); await espera
  assert.ok(tardia.detenida); assert.equal(t2.estados.length, antes); assert.equal(t2.llamadas.reemplazos.length, 0)
  await t2.gestor.alternar('microfono'); assert.equal(t2.solicitudes.microfono, 0)
})

test('liberar invalida la captura pendiente sin afectar una solicitud nueva', async () => {
  const resolver = []
  const { gestor, ultimo, llamadas } = montar({ capturas: { camara: () => new Promise(r => resolver.push(r)) } })
  const vieja = gestor.alternar('camara')
  gestor.liberar()
  assert.equal(ultimo().capturando.camara, false)
  const nueva = gestor.alternar('camara')
  const obsoleta = pista('video', 'obsoleta')
  resolver[0]({ pista: obsoleta })
  await vieja
  assert.equal(obsoleta.detenida, true)
  assert.equal(ultimo().capturando.camara, true)
  assert.equal(llamadas.reemplazos.length, 0)
  resolver[1]({ pista: pista('video', 'nueva') })
  await nueva
  assert.equal(ultimo().medios.camara, 'activo')
  assert.equal(ultimo().capturando.camara, false)
})

test('cancelar permisos al desconectar conserva el otro dispositivo y descarta errores tardíos', async () => {
  let resolver
  const { gestor, ultimo } = montar({ capturas: { camara: () => new Promise(r => { resolver = r }) } })
  await gestor.alternar('microfono')
  const permiso = gestor.alternar('camara')
  gestor.cancelarCapturas()
  resolver({ problema: 'permiso' })
  await permiso
  assert.deepEqual(ultimo().medios, { camara: 'inactivo', microfono: 'activo' })
  assert.equal(ultimo().aviso, '')
})

test('compartir sustituye solo el video y restaura una cámara previamente activa', async () => {
  const pantalla = pista('video', 'pantalla')
  const { gestor, envio, llamadas, ultimo } = montar({ capturarDisplay: async () => ({ pista: pantalla }) })
  await gestor.alternar('camara')
  await gestor.alternar('microfono')
  await gestor.iniciarPantalla()
  assert.deepEqual(llamadas.video, [['real-camara', 'pantalla']])
  assert.deepEqual(ultimo().pantalla.flujo.pistas, [pantalla])
  assert.deepEqual(ultimo().medios, { camara: 'activo', microfono: 'activo', presentando: true })
  assert.deepEqual([...envio.pistas].map(p => p.nombre).sort(), ['pantalla', 'real-microfono'])
  await gestor.alternar('camara')
  await gestor.alternar('microfono')
  assert.equal(ultimo().medios.presentando, true)
  await gestor.detenerPantalla()
  assert.deepEqual(llamadas.video.at(-1), ['pantalla', 'real-camara'])
  assert.equal(ultimo().medios.camara, 'activo')
  assert.equal(pantalla.detenida, true)
  assert.equal(ultimo().pantalla.fase, 'inactiva')
  assert.equal(ultimo().medios.presentando, undefined)
  assert.equal(llamadas.reintentos, 0)
})

test('ended duplica el evento sin duplicar la restauración ni encender la cámara', async () => {
  const pantalla = pista('video', 'pantalla')
  const { gestor, llamadas, ultimo } = montar({ capturarDisplay: async () => ({ pista: pantalla }) })
  await gestor.iniciarPantalla()
  pantalla.terminar()
  pantalla.terminar()
  await Promise.resolve()
  await Promise.resolve()
  await Promise.resolve()
  assert.deepEqual(llamadas.video, [['marcador-video', 'pantalla'], ['pantalla', 'marcador-video']])
  assert.deepEqual(ultimo().medios, MEDIOS_INACTIVOS)
  assert.equal(ultimo().pantalla.fase, 'inactiva')
})

test('cancelación y error de pantalla conservan las pistas y los medios', async () => {
  for (const resultado of [{ cancelada: true }, { error: 'Permiso bloqueado' }]) {
    const { gestor, llamadas, ultimo } = montar({ capturarDisplay: async () => resultado })
    await gestor.alternar('camara')
    await gestor.iniciarPantalla()
    assert.equal(ultimo().pantalla.fase, 'cancelada' in resultado ? 'cancelada' : 'error')
    assert.equal(ultimo().medios.camara, 'activo')
    assert.deepEqual(llamadas.video, [])
    assert.equal(llamadas.medios.length, 1)
  }
})

test('solo abre un selector y libera capturas que llegan tras perder sesión', async () => {
  let resolver
  let solicitudes = 0
  const { gestor, ultimo, llamadas } = montar({
    capturarDisplay: () => { solicitudes++; return new Promise(resolve => { resolver = resolve }) },
  })
  const operacion = gestor.iniciarPantalla()
  await gestor.iniciarPantalla()
  assert.equal(solicitudes, 1)
  gestor.limpiarPantalla()
  const tardia = pista('video', 'tardía')
  resolver({ pista: tardia })
  await operacion
  assert.equal(tardia.detenida, true)
  assert.equal(ultimo().pantalla.fase, 'inactiva')
  assert.deepEqual(llamadas.video, [])
})

test('perder conexión retira la pantalla activa del flujo para los pares tardíos o nuevos', async () => {
  const pantalla = pista('video', 'pantalla')
  const { gestor, envio, ultimo } = montar({ capturarDisplay: async () => ({ pista: pantalla }) })
  await gestor.iniciarPantalla()
  gestor.limpiarPantalla()
  assert.equal(pantalla.detenida, true)
  assert.equal(envio.pistas.has(pantalla), false)
  assert.equal(ultimo().medios.presentando, undefined)
  assert.equal(ultimo().pantalla.fase, 'inactiva')
})

test('si un emisor rechaza la pantalla se restaura el video sin reiniciar la llamada', async () => {
  const pantalla = pista('video', 'pantalla')
  const { gestor, llamadas, ultimo } = montar({
    capturarDisplay: async () => ({ pista: pantalla }),
    reemplazarVideo: (_anterior, nueva) => nueva !== pantalla,
  })
  await gestor.iniciarPantalla()
  assert.deepEqual(llamadas.video, [['marcador-video', 'pantalla'], ['pantalla', 'marcador-video']])
  assert.equal(llamadas.reintentos, 0)
  assert.equal(ultimo().pantalla.fase, 'error')
  assert.equal(ultimo().medios.presentando, undefined)
  assert.equal(pantalla.detenida, true)
})
