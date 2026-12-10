export function focoAlRetirarControl(control: HTMLElement, destino: () => HTMLElement | null): () => void {
  return () => {
    const documento = control.ownerDocument
    if (documento.activeElement !== control) return
    // React limpia la referencia antes de retirar el nodo. Si sigue montado o el foco ya se movió, no intervenimos.
    queueMicrotask(() => {
      if (!control.isConnected && (documento.activeElement === documento.body || documento.activeElement === null)) {
        destino()?.focus({ preventScroll: true })
      }
    })
  }
}
