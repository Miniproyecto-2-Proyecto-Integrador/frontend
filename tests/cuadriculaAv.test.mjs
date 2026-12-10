import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
const { ListaParticipantes } = await import('../src/components/chat/ListaParticipantes.tsx')

const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const YO = uuid(1); const LUIS = uuid(2); const EVA = uuid(3)
const entrada = (id, n, nombre, medios, esAnfitrion = false) => ({ participanteId: `p${n}`, conexionAvId: id, nombre, esAnfitrion, medios })
const presencia = [
  { nombre: 'ana', esAnfitrion: true, participanteId: 'p1' }, { nombre: 'luis', esAnfitrion: false, participanteId: 'p2' },
  { nombre: 'eva', esAnfitrion: false, participanteId: 'p3' }, { nombre: 'omar', esAnfitrion: false, participanteId: 'p4' },
]
const flujoConVideo = { getVideoTracks: () => [{ readyState: 'live' }] }
const flujoSinVideo = { getVideoTracks: () => [] }
const vista = ({ pares, fase = 'activo' } = {}) => ({
  fase, mensaje: '', conexionAvId: YO, version: 1,
  estado: {
    salaId: 'Ab3_xY-9', paraAvId: YO, revision: 3,
    participantes: [
      entrada(YO, 1, 'ana', { camara: 'inactivo', microfono: 'activo' }, true),
      entrada(LUIS, 2, 'luis', { camara: 'activo', microfono: 'inactivo' }),
      entrada(EVA, 3, 'eva', { camara: 'no-disponible', microfono: 'activo' }),
    ],
    pares: [],
  },
  pares: pares ?? [
    { parId: uuid(10), remotoAvId: LUIS, estado: 'conectado', flujo: flujoConVideo },
    { parId: uuid(11), remotoAvId: EVA, estado: 'conectado', flujo: flujoSinVideo },
  ],
})
const render = (extra = {}) => renderToStaticMarkup(createElement(ListaParticipantes, {
  participantes: presencia, estado: 'conectada', miNombre: 'ana', av: { vista: vista(), flujoLocal: null, silenciado: false }, ...extra,
}))
const recuadros = html => html.split('<li ').slice(1)
const tile = (html, nombre) => recuadros(html).find(t => t.includes(`>${nombre}`))

test('cada recuadro se describe para el lector de pantalla con nombre, cámara, micrófono y conexión', () => {
  const html = render()
  assert.match(tile(html, 'ana'), /<span class="sr-only">ana \(tú\), anfitrión\. Cámara apagada\. Micrófono activo\.<\/span>/)
  assert.match(tile(html, 'luis'), /<span class="sr-only">luis\. Cámara activa\. Micrófono apagado\.<\/span>/)
  assert.match(tile(html, 'eva'), /<span class="sr-only">eva\. Cámara no disponible\. Micrófono activo\.<\/span>/)
})
test('quien está en la sala sin llamada conserva su recuadro con avatar y se dice que no está en la llamada', () => {
  const omar = tile(render(), 'omar')
  assert.match(omar, /Cámara apagada\. Micrófono apagado\. No está en la llamada\./)
  assert.doesNotMatch(omar, /<video/)
  assert.match(omar, />O<\/span>/) // inicial como avatar
})
test('los indicadores muestran el estado con íconos distintos y no solo con color', () => {
  const luis = tile(render(), 'luis')
  assert.match(luis, /title="Micrófono apagado"><svg[^>]*lucide-mic-off/)
  assert.match(luis, /title="Cámara activa"><svg[^>]*lucide-video[" ]/)
  const ana = tile(render(), 'ana')
  assert.match(ana, /title="Micrófono activo"><svg[^>]*lucide-mic[" ]/)
  assert.match(ana, /title="Cámara apagada"><svg[^>]*lucide-video-off/)
  assert.match(tile(render(), 'eva'), /title="Cámara no disponible"><svg[^>]*lucide-video-off/)
})
test('los íconos, chips y la etiqueta visual del nombre no se leen dos veces', () => {
  const luis = tile(render(), 'luis')
  assert.match(luis, /<span aria-hidden="true" class="flex shrink-0 items-center gap-1 rounded-md bg-papel/) // indicadores
  assert.match(luis, /<span aria-hidden="true" class="flex min-w-0 items-center justify-between[^"]*">/) // pie con el nombre
  assert.match(tile(render(), 'ana'), /aria-hidden="true" class="flex min-w-0 flex-wrap[^"]*"[^>]*><span[^>]*>.*Anfitrión/)
})
test('el video se muestra solo si la cámara está declarada activa y hay una pista viva; si no, avatar', () => {
  const html = render()
  assert.match(tile(html, 'luis'), /<video[^>]*object-contain/)
  assert.doesNotMatch(tile(html, 'luis'), /AvatarUsuario|>L<\/span>/)
  const eva = tile(html, 'eva') // reproduce su audio pero sin video visible
  assert.match(eva, /<video[^>]*class="sr-only"/); assert.match(eva, />E<\/span>/)
})
test('estados de carga y error de la conexión con cada persona', () => {
  const pares = [{ parId: uuid(10), remotoAvId: LUIS, estado: 'negociando', flujo: null }, { parId: uuid(11), remotoAvId: EVA, estado: 'fallido', flujo: null }]
  const html = render({ av: { vista: vista({ pares }), flujoLocal: null, silenciado: false } })
  assert.match(tile(html, 'luis'), /Conectando…/); assert.match(tile(html, 'luis'), /Cámara activa\. Micrófono apagado\. Conectando\./)
  assert.match(tile(html, 'eva'), /Sin conexión/); assert.match(tile(html, 'eva'), /Sin conexión de cámara y micrófono\./)
  assert.doesNotMatch(tile(html, 'ana'), /Conectando…|Sin conexión/)
  assert.doesNotMatch(tile(render(), 'luis'), /Conectando…|Sin conexión/)
})
test('mi recuadro avisa que está conectando mientras la llamada se establece', () => {
  const v = { fase: 'conectando', mensaje: '', conexionAvId: null, estado: null, pares: [], version: 1 }
  const html = render({ av: { vista: v, flujoLocal: null, silenciado: false } })
  assert.match(tile(html, 'ana'), /Conectando…/); assert.doesNotMatch(tile(html, 'luis'), /Conectando…/)
})
test('la cuadrícula conserva todas las tarjetas de 1 a 32 participantes', () => {
  const con = n => render({ participantes: presencia.slice(0, n).concat(Array.from({ length: Math.max(0, n - 4) }, (_, i) => ({ nombre: `x${i}`, esAnfitrion: false }))) })
  for (const n of [1, 2, 3, 4, 6, 8, 32]) assert.equal(recuadros(con(n)).length, n)
})

test('el algoritmo compara ambas dimensiones y centra la última fila incompleta', async () => {
  const { distribuirParticipantes, inicioFilaIncompleta } = await import('../src/services/distribucionParticipantes.ts')
  const individual = distribuirParticipantes(1, 1400, 660, 'normal')
  assert.equal(individual.columnas, 1)
  assert.ok(individual.ancho < 1400 && individual.alto <= 660)
  assert.ok(Math.abs(individual.ancho / individual.alto - 16 / 9) < 0.02)
  assert.equal(distribuirParticipantes(2, 1400, 660, 'normal').columnas, 2)
  assert.equal(distribuirParticipantes(3, 1400, 660, 'normal').columnas, 2)
  assert.equal(distribuirParticipantes(3, 1400, 340, 'normal').columnas, 3)
  assert.equal(distribuirParticipantes(4, 1400, 660, 'normal').columnas, 2)
  assert.equal(inicioFilaIncompleta(2, 3, 2), 2)
  const conChat = distribuirParticipantes(4, 950, 660, 'normal')
  assert.ok(conChat.ancho < distribuirParticipantes(4, 1400, 660, 'normal').ancho)
  const columna = distribuirParticipantes(4, 230, 580, 'columna')
  assert.equal(columna.columnas, 1)
  assert.ok(4 * columna.alto + 24 <= 580)
  const limitada = distribuirParticipantes(8, 226, 410, 'columna')
  assert.ok(limitada.ancho <= 226 && limitada.alto * 8 > 410)
  assert.equal(distribuirParticipantes(4, 350, 0, 'debajo').columnas, 2)
})

test('sin datos de la llamada la lista sigue funcionando con la presencia', () => {
  const html = renderToStaticMarkup(createElement(ListaParticipantes, { participantes: presencia.slice(0, 2), estado: 'conectada', miNombre: 'ana' }))
  assert.equal(recuadros(html).length, 2); assert.match(html, /Participantes <span[^>]*>\(2\)/); assert.match(html, /No está en la llamada\./)
})
test('el pie del recuadro pone nombre e indicadores en una misma fila: el nombre cede espacio y no se monta con los íconos', () => {
  const luis = tile(render(), 'luis')
  const pie = luis.slice(luis.indexOf('flex min-w-0 items-center justify-between'))
  assert.ok(pie.indexOf('min-w-0 truncate') < pie.indexOf('flex shrink-0 items-center'), 'nombre y luego indicadores, dentro del mismo pie')
  assert.match(pie, /truncate/) // el nombre visual cede espacio
  assert.doesNotMatch(luis, /max-w-\[calc\(100%-/)
})
test('las acciones de la lista (silenciar a los demás) van junto al título, no dentro de la rejilla', () => {
  const html = render({ acciones: createElement('button', null, 'Silenciar a los demás') })
  const cabecera = html.slice(0, html.indexOf('<ul'))
  assert.match(cabecera, /<h2 id="titulo-participantes"[^>]*>.*Participantes.*<\/h2><button>Silenciar a los demás<\/button>/)
  assert.doesNotMatch(html.slice(html.indexOf('<ul')), /Silenciar a los demás/)
  assert.doesNotMatch(render(), /Silenciar a los demás/)
})

test('la sala vacía ofrece copiar el ID y el recuadro propio muestra el permiso pendiente', () => {
  const html = render({
    participantes: presencia.slice(0, 1), idSala: 'Ab3_xY-9',
    av: { vista: vista(), flujoLocal: null, silenciado: false, capturando: { camara: true, microfono: false } },
  })
  assert.match(html, /Aún no hay nadie más/)
  assert.match(html, /Copiar ID de sala Ab3_xY-9/)
  assert.match(tile(html, 'ana'), /Activando cámara…/)
})

test('el recuadro propio refleja el dispositivo local aunque el snapshot todavía muestre la cámara activa', () => {
  const html = render({
    av: { vista: vista(), flujoLocal: null, silenciado: false, medios: { camara: 'inactivo', microfono: 'activo' } },
  })
  assert.match(tile(html, 'ana'), /Cámara apagada\. Micrófono activo\./)
})

test('un snapshot tardío muestra las dos pantallas y detener una conserva la otra', async () => {
  const { listarPresentaciones, esEstadoSalaAv } = await import('../src/services/av.ts')
  const { EscenarioPresentaciones } = await import('../src/components/av/EscenarioPresentaciones.tsx')
  const v = vista()
  const [, luis, eva] = v.estado.participantes
  luis.medios.presentando = true
  eva.medios.presentando = true
  v.pares[1].flujo = flujoConVideo
  assert.equal(esEstadoSalaAv(v.estado), true)
  const renderizar = () => renderToStaticMarkup(createElement(EscenarioPresentaciones, {
    presentaciones: listarPresentaciones(v, null), compacto: false,
  }))
  const ambas = renderizar()
  assert.match(ambas, /luis está presentando/)
  assert.match(ambas, /eva está presentando/)
  assert.match(ambas, /lg:grid-cols-2/)
  assert.match(ambas, /<section aria-label="Pantallas compartidas" tabindex="0"[^>]*focus-visible:-outline-offset-4/)
  assert.equal([...ambas.matchAll(/<video[^>]*muted=""[^>]*object-contain/g)].length, 2)
  const recuadros = render({ presentando: true, av: { vista: v, flujoLocal: null, silenciado: false } })
  assert.match(tile(recuadros, 'luis'), /Presentando/)
  assert.match(tile(recuadros, 'luis'), /<video[^>]*class="sr-only"/)
  assert.doesNotMatch(tile(recuadros, 'luis'), /<video[^>]*muted=""/)
  assert.doesNotMatch(tile(recuadros, 'eva'), /<video[^>]*muted=""/)
  assert.doesNotMatch(recuadros, /Activar sonido/)
  delete luis.medios.presentando
  const una = renderizar()
  assert.doesNotMatch(una, /luis está presentando|lg:grid-cols-2|tabindex="0"/)
  assert.match(una, /eva está presentando/)
  delete eva.medios.presentando
  assert.equal(renderizar(), '')
  eva.medios.presentando = 'sí'
  assert.equal(esEstadoSalaAv(v.estado), false)
})

test('vista previa propia sin espejo y con proporción completa', async () => {
  const { listarPresentaciones } = await import('../src/services/av.ts')
  const { EscenarioPresentaciones } = await import('../src/components/av/EscenarioPresentaciones.tsx')
  const html = renderToStaticMarkup(createElement(EscenarioPresentaciones, {
    presentaciones: listarPresentaciones(vista(), flujoConVideo), compacto: true,
  }))
  assert.match(html, /Vista previa de lo que ven los demás/)
  assert.match(html, /<video[^>]*muted=""[^>]*object-contain/)
  assert.doesNotMatch(html, /scale-x|Gira el celular/)
})

test('los nombres largos se truncan visualmente conservando el nombre completo', () => {
  const nombre = 'Una persona con un nombre extraordinariamente largo para el escenario'
  const html = render({ participantes: [{ nombre, esAnfitrion: true }] })
  assert.ok(html.includes(`title="${nombre}"`))
  assert.ok(html.includes(`<span class="sr-only">${nombre}, anfitrión.`))
  assert.match(html, /truncate/)
})
