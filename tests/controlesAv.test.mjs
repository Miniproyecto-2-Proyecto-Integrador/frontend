import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
const { ControlesAv, SilenciarDemas } = await import('../src/components/av/ControlesAv.tsx')

const apagados = { camara: 'inactivo', microfono: 'inactivo' }
const sin = { camara: false, microfono: false }
const controles = (extra = {}) => renderToStaticMarkup(createElement(ControlesAv, { medios: apagados, capturando: sin, disponible: true, onCamara() {}, onMicrofono() {}, ...extra }))
const botones = html => html.match(/<button[^>]*>.*?<\/button>/g) ?? []

test('la barra tiene micrófono y cámara, en ese orden, y nada más', () => {
  const b = botones(controles())
  assert.equal(b.length, 2)
  assert.match(b[0], /Activar micrófono/); assert.match(b[1], /Activar cámara/)
  assert.doesNotMatch(controles(), /Silenciar a los demás|Escuchar a los demás/)
})
test('en celular son botones cuadrados de solo ícono y el texto queda para el lector de pantalla', () => {
  for (const boton of botones(controles())) {
    assert.match(boton, /max-lg:size-11/); assert.match(boton, /max-lg:px-0/); assert.match(boton, /shrink-0/)
    assert.match(boton, /<svg[^>]*aria-hidden="true"/); assert.match(boton, /<span class="max-lg:sr-only">/)
  }
})
test('el ícono y el texto cambian con el estado: tachado y «Activar» si está apagado', () => {
  const apagado = botones(controles())
  assert.match(apagado[0], /lucide-mic-off/); assert.match(apagado[1], /lucide-video-off/)
  const encendidos = botones(controles({ medios: { camara: 'activo', microfono: 'activo' } }))
  assert.match(encendidos[0], /bg-hoja-suave!/)
  assert.match(encendidos[1], /bg-hoja-suave!/)
  assert.match(encendidos[0], /lucide-mic[" ][^>]*>.*Silenciar micrófono/); assert.match(encendidos[1], /lucide-video[" ][^>]*>.*Apagar cámara/)
  assert.match(botones(controles({ medios: { camara: 'no-disponible', microfono: 'no-disponible' } }))[1], /Activar cámara/)
})
test('se deshabilitan sin conexión o mientras se pide el permiso de ese dispositivo', () => {
  const deshabilitado = boton => /aria-disabled="true"/.test(boton)
  assert.doesNotMatch(controles({ disponible: false }), / disabled=""/)
  assert.match(controles({ disponible: false }), /Disponible cuando se conecten el audio y el video/)
  assert.equal(botones(controles({ disponible: false })).filter(deshabilitado).length, 2)
  const b = botones(controles({ capturando: { camara: true, microfono: false } }))
  assert.ok(!deshabilitado(b[0])); assert.ok(deshabilitado(b[1]))
  assert.equal(botones(controles()).filter(deshabilitado).length, 0)
})
test('silenciar a los demás: botón cuadrado en celular, estado con aria-pressed y texto que cambia', () => {
  const normal = renderToStaticMarkup(createElement(SilenciarDemas, { silenciado: false, onAlternar() {} }))
  assert.match(normal, /aria-pressed="false"/); assert.match(normal, /Silenciar a los demás/); assert.match(normal, /lucide-volume-2/)
  assert.match(normal, /max-sm:size-11/); assert.match(normal, /<span class="max-sm:sr-only">/)
  const silenciado = renderToStaticMarkup(createElement(SilenciarDemas, { silenciado: true, onAlternar() {} }))
  assert.match(silenciado, /aria-pressed="true"/); assert.match(silenciado, /Escuchar a los demás/); assert.match(silenciado, /lucide-volume-x/)
})
test('con el chat abierto en celular el botón de silenciar se compacta', () => {
  const compacto = renderToStaticMarkup(createElement(SilenciarDemas, { silenciado: false, compacto: true, onAlternar() {} }))
  assert.match(compacto, /max-lg:min-h-9/); assert.match(compacto, /max-sm:size-9/); assert.doesNotMatch(compacto, /max-sm:size-11/)
})

test('cada botón referencia su descripción contextual y permite apagar un medio activo sin conexión', () => {
  const html = controles({ medios: { camara: 'activo', microfono: 'inactivo' }, disponible: false })
  const [microfono, camara] = botones(html)
  const id = camara.match(/aria-describedby="([^"]+)"/)[1]
  assert.ok(html.includes(`id="${id}" role="tooltip"`))
  assert.match(html, /Tu cámara está encendida. Pulsa para apagarla./)
  assert.match(microfono, /aria-disabled="true"/)
  assert.doesNotMatch(camara, /aria-disabled="true"/)
})

test('los avisos distinguen permiso pendiente, éxito y fallo de sincronización', async () => {
  const { AvisosAv } = await import('../src/components/av/AvisosAv.tsx')
  const avisos = (capturando, anuncio = '', mediosSinConfirmar = false) => renderToStaticMarkup(createElement(AvisosAv, {
    vista: { fase: 'activo', pares: [], mediosSinConfirmar }, capturando, aviso: '', anuncio,
    onReintentar() {}, onReintentarMedios() {},
  }))
  assert.match(avisos({ camara: true, microfono: false }), /Pidiendo permiso para la cámara…/)
  assert.match(avisos({ camara: false, microfono: true }), /Pidiendo permiso para el micrófono…/)
  assert.match(avisos(sin, 'Cámara activada.'), /bg-exito-fondo.*Cámara activada/)
  assert.match(avisos(sin, '', true), /Volver a sincronizar/)
})

test('compartir pantalla ofrece nombres y descripciones según capacidad y estado', async () => {
  const { ControlPantalla } = await import('../src/components/av/ControlesPantalla.tsx')
  const control = (fase, bloqueo) => renderToStaticMarkup(createElement(ControlPantalla, {
    pantalla: { fase, flujo: null, aviso: '' }, bloqueo, iniciar() {}, detener() {},
  }))
  assert.match(control('inactiva'), /Compartir pantalla/)
  assert.doesNotMatch(control('inactiva'), /aria-disabled="true"/)
  assert.match(control('activa'), /Dejar de compartir/)
  const bloqueado = control('inactiva', 'Este navegador no permite iniciar una captura.')
  assert.match(bloqueado, /aria-disabled="true"/)
  assert.match(bloqueado, /aria-describedby="[^"]+"/)
  assert.match(bloqueado, /no permite iniciar una captura/)
  assert.match(control('eligiendo'), /aria-disabled="true"/)
})

test('confirmar la salida mientras se presenta tiene nombre, descripción y Cancelar como primera acción', async () => {
  const { DialogoSalirPresentando } = await import('../src/components/salas/DialogoSalirPresentando.tsx')
  const html = renderToStaticMarkup(createElement(DialogoSalirPresentando, { cancelar() {}, confirmar() {} }))
  assert.match(html, /<dialog[^>]*aria-labelledby="salir-sala-titulo"[^>]*aria-describedby="salir-sala-detalle"/)
  assert.match(botones(html)[0], /Cancelar/)
  assert.match(botones(html)[1], /Salir de la sala/)
})
