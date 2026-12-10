import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
const { ChatSala } = await import('../src/components/chat/ChatSala.tsx')
const { ListaParticipantes } = await import('../src/components/chat/ListaParticipantes.tsx')
const { AnunciosSala } = await import('../src/components/chat/AnunciosSala.tsx')

const mensajes = [
  { id: 'a', salaId: 'Ab3_xY-9', autor: 'luis', texto: 'Hola, ¿empezamos?', creadoEn: '2026-11-23T15:00:00.000Z', esPropio: false },
  { id: 'b', salaId: 'Ab3_xY-9', autor: 'ana', texto: 'Sí, vamos', creadoEn: '2026-11-23T15:01:00.000Z', esPropio: true },
]
const historial = { estado: 'listo', error: '', hayMas: false, cargandoMas: false, errorMas: '', aviso: '', reintentar() {}, cargarAnteriores: async () => ({ hayMas: false }) }
const chat = (extra = {}) => renderToStaticMarkup(createElement(ChatSala, { mensajes, estado: 'conectada', enviar: async () => {}, historial, ...extra }))

test('el chat muestra autor, hora y texto de cada mensaje y distingue los propios sin depender del color', () => {
  const html = chat()
  assert.match(html, /<strong[^>]*>luis<\/strong><time dateTime="2026-11-23T15:00:00.000Z"/)
  assert.match(html, /<strong[^>]*>Tú<\/strong>/)
  assert.match(html, /Hola, ¿empezamos\?/)
  assert.ok(html.indexOf('luis') < html.indexOf('Tú'), 'orden cronológico')
})
test('la región de mensajes se puede recorrer con teclado y tiene nombre', () => {
  assert.match(chat(), /role="region" aria-label="Mensajes de la sala" tabindex="0"/)
})
test('sala sin mensajes muestra un estado vacío amable', () => {
  assert.match(chat({ mensajes: [] }), /Aún no hay mensajes en esta sala/)
})
test('el campo de mensaje tiene etiqueta, ayuda de teclado y alerta para errores', () => {
  const html = chat()
  assert.match(html, /<label for="mensaje-chat"[^>]*>Escribe un mensaje<\/label>/)
  assert.match(html, /aria-describedby="mensaje-chat-ayuda"/)
  assert.match(html, /Enter envía el mensaje\. Mayús \+ Enter agrega una línea nueva\./)
  assert.match(html, /id="mensaje-chat-error" role="alert"/)
  assert.match(html, /type="submit"[^>]*>.*Enviar/)
})
test('el estado de la conexión se ve con texto', () => {
  assert.match(chat(), /Chat en vivo/)
  assert.match(chat({ estado: 'conectando' }), /Conectando…/)
  assert.match(chat({ estado: 'sin-conexion' }), /Sin conexión/)
})
test('participantes: cantidad, anfitrión primero con etiqueta y «tú» en la propia cuenta', () => {
  const html = renderToStaticMarkup(createElement(ListaParticipantes, {
    participantes: [{ nombre: 'luis', esAnfitrion: true }, { nombre: 'ana', esAnfitrion: false }], estado: 'conectada', miNombre: 'ana',
  }))
  assert.match(html, /Participantes <span[^>]*>\(2\)/)
  assert.match(html, /<ul aria-labelledby="titulo-participantes"/)
  assert.ok(html.indexOf('luis') < html.indexOf('ana'))
  assert.match(html, /Anfitrión/); assert.match(html, /\(tú\)/)
})
test('participantes: carga y pérdida de conexión se explican', () => {
  const sin = estado => renderToStaticMarkup(createElement(ListaParticipantes, { participantes: [], estado }))
  assert.match(sin('conectando'), /Buscando quién está en la sala/)
  assert.match(sin('sin-conexion'), /No pudimos ver quién está en la sala/)
})
test('los anuncios van en una región de estado educada y oculta a la vista', () => {
  const html = renderToStaticMarkup(createElement(AnunciosSala, { anuncios: [{ clave: 1, texto: 'luis entró a la sala.' }, { clave: 2, texto: 'luis escribió: hola' }] }))
  assert.match(html, /role="status" aria-live="polite"[^>]*class="sr-only"/)
  assert.match(html, /<p>luis entró a la sala\.<\/p><p>luis escribió: hola<\/p>/)
})

test('el panel plegado sale de la cuadrícula pero conserva el historial y el formulario en el HTML', async () => {
  const { DistribucionSala } = await import('../src/components/salas/DistribucionSala.tsx')
  const mostrar = abierto => renderToStaticMarkup(createElement(DistribucionSala, {
    chatAbierto: abierto, escenario: createElement('div', null, 'Escenario'),
    chat: createElement(ChatSala, { abierto, cerrar() {}, historial, mensajes, estado: 'conectada', enviar: async () => {} }),
  }))
  const cerrado = mostrar(false)
  const abierto = mostrar(true)
  assert.match(cerrado, /id="panel-chat" hidden=""/)
  assert.match(cerrado, /grid-cols-1 grid-rows-1/)
  assert.doesNotMatch(abierto, /id="panel-chat" hidden/)
  assert.match(abierto, /lg:grid-cols-/)
  for (const html of [cerrado, abierto]) {
    assert.match(html, /Hola, ¿empezamos\?/)
    assert.match(html, /<textarea id="mensaje-chat"/)
    assert.match(html, /aria-label="Cerrar chat"/)
  }
})

test('el control de chat comunica su estado y cuenta únicamente pendientes al estar plegado', async () => {
  const { ControlChat } = await import('../src/components/chat/ControlChat.tsx')
  const boton = abierto => renderToStaticMarkup(createElement(ControlChat, { abierto, sinLeer: 3, alternar() {} }))
  assert.match(boton(false), /aria-label="Abrir chat, 3 mensajes sin leer"/)
  assert.match(boton(false), /aria-expanded="false" aria-controls="panel-chat"/)
  assert.match(boton(true), /aria-label="Cerrar chat" aria-expanded="true"/)
  assert.doesNotMatch(boton(true), /mensajes sin leer/)
})

test('leer y plegar conserva el historial e ignora duplicados y mensajes propios', async () => {
  const { CHAT_INICIAL, actualizarChat } = await import('../src/services/chat.ts')
  assert.equal(CHAT_INICIAL.abierto, false)
  const reducir = (estado, ...acciones) => acciones.reduce(actualizarChat, estado)
  const remoto = mensajes[0]; const propio = mensajes[1]
  const atrasado = { ...remoto, id: 'anterior', creadoEn: '2026-11-23T14:00:00.000Z' }
  const recibir = mensaje => ({ tipo: 'recibir', mensaje })
  const plegado = reducir(CHAT_INICIAL, recibir(remoto), recibir(remoto), recibir(propio), { tipo: 'incorporar', mensajes: [atrasado, remoto] })
  assert.equal(plegado.sinLeer, 1)
  assert.equal(plegado.mensajes.length, 3)
  const abierto = reducir(plegado, { tipo: 'alternar' }, recibir({ ...remoto, id: 'nuevo' }))
  assert.equal(abierto.sinLeer, 0)
  assert.equal(abierto.abierto, true)
  const cerrado = reducir(abierto, { tipo: 'cerrar' }, recibir({ ...remoto, id: 'otro' }))
  assert.equal(cerrado.sinLeer, 1)
  assert.equal(cerrado.mensajes.length, 5)
})
