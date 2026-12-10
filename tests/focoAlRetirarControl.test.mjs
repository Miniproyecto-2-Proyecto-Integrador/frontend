import './soporte/cargarFuentes.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
const { focoAlRetirarControl } = await import('../src/services/focoAlRetirarControl.ts')

function preparar() {
  const documento = { body: {}, activeElement: null }
  const boton = { ownerDocument: documento, isConnected: true }
  documento.activeElement = boton
  const destino = { focus() { documento.activeElement = destino } }
  return { documento, boton, destino, retirarRef: focoAlRetirarControl(boton, () => destino) }
}

test('si el control sigue montado tras el intento fallido, conserva su foco', async () => {
  const { documento, boton, retirarRef } = preparar()
  retirarRef()
  await Promise.resolve()
  assert.equal(documento.activeElement, boton)
})

test('cuando desaparece el control enfocado, el foco pasa al destino', async () => {
  const { documento, boton, destino, retirarRef } = preparar()
  retirarRef()
  boton.isConnected = false
  documento.activeElement = documento.body
  await Promise.resolve()
  assert.equal(documento.activeElement, destino)
})

test('retirar el control no roba el foco si el usuario ya pasó a otro elemento', async () => {
  const { documento, boton, retirarRef } = preparar()
  const otro = {}
  retirarRef()
  boton.isConnected = false
  documento.activeElement = otro
  await Promise.resolve()
  assert.equal(documento.activeElement, otro)
})
