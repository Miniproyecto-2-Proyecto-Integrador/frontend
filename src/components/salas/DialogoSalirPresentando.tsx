import { useEffect, useRef } from 'react'
import { Button } from '../common/Button'

export function DialogoSalirPresentando({ cancelar, confirmar }: { cancelar: () => void; confirmar: () => void }) {
  const dialogo = useRef<HTMLDialogElement>(null)
  const cancelarRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const elemento = dialogo.current
    elemento?.showModal()
    cancelarRef.current?.focus()
    return () => elemento?.close()
  }, [])
  return <dialog ref={dialogo} aria-labelledby="salir-sala-titulo" aria-describedby="salir-sala-detalle"
    className="m-auto w-[90vw] max-w-lg rounded-3xl border border-borde-tarjeta bg-papel p-6 text-texto shadow-papel backdrop:bg-corteza/55"
    onCancel={evento => { evento.preventDefault(); cancelar() }}>
    <h2 id="salir-sala-titulo">¿Salir de la sala?</h2>
    <p id="salir-sala-detalle" className="mt-3">Estás presentando. Si sales, dejarás de compartir tu pantalla y se apagarán tu cámara y tu micrófono.</p>
    <div className="mt-6 flex flex-wrap gap-3">
      <Button ref={cancelarRef} variante="secundario" onClick={cancelar}>Cancelar</Button>
      <Button variante="peligro" onClick={confirmar}>Salir de la sala</Button>
    </div>
  </dialog>
}
