export const SEPARACION_TARJETAS = 8

type Modo = 'normal' | 'columna' | 'debajo'
type Distribucion = { columnas: number; ancho: number; alto: number }

export function distribuirParticipantes(cantidad: number, ancho: number, alto: number, modo: Modo): Distribucion | null {
  if (cantidad < 1 || ancho < 24) return null

  const separacion = SEPARACION_TARJETAS
  const proporcion = modo === 'normal' ? 16 / 9 : 1.65
  // Reservan espacio para el pie, las etiquetas y un área multimedia utilizable.
  const altoMinimo = modo === 'normal' ? 108 : 94
  const anchoMinimo = Math.min(ancho, modo === 'normal' ? 146 : 118)
  const limite = Math.min(cantidad, Math.max(1, Math.floor((ancho + separacion) / (anchoMinimo + separacion))))
  const anchoPorColumna = (columnas: number) => (ancho - separacion * (columnas - 1)) / columnas

  if (modo === 'debajo') {
    const columnas = Math.min(cantidad, ancho >= 256 ? 2 : 1)
    const anchoTarjeta = Math.floor(anchoPorColumna(columnas))
    return { columnas, ancho: anchoTarjeta, alto: Math.max(altoMinimo, Math.floor(anchoTarjeta / proporcion)) }
  }

  let mejor: Distribucion | null = null
  for (let columnas = 1; columnas <= (modo === 'columna' ? 1 : limite); columnas += 1) {
    const filas = Math.ceil(cantidad / columnas)
    const altoPorFila = Math.floor((alto - separacion * (filas - 1)) / filas)
    const anchoTarjeta = Math.floor(Math.min(anchoPorColumna(columnas), altoPorFila * proporcion))
    if (altoPorFila < altoMinimo || anchoTarjeta < anchoMinimo) continue
    const altoTarjeta = Math.max(altoMinimo, Math.floor(anchoTarjeta / proporcion))
    const candidata = { columnas, ancho: anchoTarjeta, alto: altoTarjeta }
    // Para cuatro personas se prefiere 2×2 cuando la diferencia de tamaño es marginal.
    if (!mejor || candidata.ancho > mejor.ancho * (cantidad === 4 && mejor.columnas === 2 ? 1.1 : 1)
      || (cantidad === 4 && columnas === 2 && candidata.ancho >= mejor.ancho * 0.9)) mejor = candidata
  }
  if (mejor) return mejor

  // Si no caben todas al tamaño mínimo, se prioriza el ancho y se permite desplazamiento vertical.
  const columnas = modo === 'columna' ? 1 : limite
  const anchoTarjeta = Math.floor(anchoPorColumna(columnas))
  const altoTarjeta = Math.max(altoMinimo, Math.floor(anchoTarjeta / proporcion))
  return { columnas, ancho: anchoTarjeta, alto: altoTarjeta }
}

export function inicioFilaIncompleta(indice: number, cantidad: number, columnas: number): number | undefined {
  const pendientes = cantidad % columnas
  return pendientes && indice === cantidad - pendientes ? columnas - pendientes + 1 : undefined
}
