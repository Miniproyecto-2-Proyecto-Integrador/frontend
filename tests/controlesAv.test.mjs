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
    assert.match(boton, /max-sm:size-11/); assert.match(boton, /max-sm:px-0/); assert.match(boton, /shrink-0/)
    assert.match(boton, /<svg[^>]*aria-hidden="true"/); assert.match(boton, /<span class="max-sm:sr-only">/)
  }
})
test('el ícono y el texto cambian con el estado: tachado y «Activar» si está apagado', () => {
  const apagado = botones(controles())
  assert.match(apagado[0], /lucide-mic-off/); assert.match(apagado[1], /lucide-video-off/)
  const encendidos = botones(controles({ medios: { camara: 'activo', microfono: 'activo' } }))
  assert.match(encendidos[0], /lucide-mic[" ][^>]*>.*Silenciar micrófono/); assert.match(encendidos[1], /lucide-video[" ][^>]*>.*Apagar cámara/)
  assert.match(botones(controles({ medios: { camara: 'no-disponible', microfono: 'no-disponible' } }))[1], /Activar cámara/)
})
test('se deshabilitan sin conexión o mientras se pide el permiso de ese dispositivo', () => {
  const deshabilitado = boton => / disabled=""/.test(boton) // las clases «disabled:» no cuentan: se mira el atributo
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
