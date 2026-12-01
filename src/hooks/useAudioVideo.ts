import { useCallback, useEffect, useRef, useState } from 'react'
import { capturarMedios, detenerFlujo, textoProblemasMedios } from '../services/medios'
import { crearControladorAv, VISTA_AV_INICIAL } from '../services/realtime/audioVideo'
import type { ControladorAv, FabricaPeer, VistaAv } from '../services/realtime/audioVideo'
import { cargarFabricaPeer } from '../services/realtime/peerSimple'
import type { EstadoConexion, SocketSala } from '../services/realtime/salaTiempoReal'
import type { Medios } from '../types/av'

const SIN_MEDIOS: Medios = { camara: 'no-disponible', microfono: 'no-disponible' }

// US-12: audio y video de la sala. Usa la conexión de la sala (no abre otra), captura cámara y micrófono cuando la persona
// pulsa «Unirse» y libera las pistas al detener, al fallar o al salir. Un fallo aquí nunca toca el chat ni la presencia.
export function useAudioVideo({ socket, idSala, estado }: { socket: SocketSala | null; idSala: string | undefined; estado: EstadoConexion }) {
  const [vista, setVista] = useState<VistaAv>(VISTA_AV_INICIAL)
  const [flujoLocal, setFlujoLocal] = useState<MediaStream | null>(null)
  const [medios, setMedios] = useState<Medios>(SIN_MEDIOS)
  const [aviso, setAviso] = useState('')
  const [capturando, setCapturando] = useState(false)
  const [silenciado, setSilenciado] = useState(false)
  const controlador = useRef<ControladorAv | null>(null)
  const fabrica = useRef<FabricaPeer | null>(null)
  const local = useRef<MediaStream | null>(null)
  const mediosRef = useRef<Medios>(SIN_MEDIOS)
  const ocupado = useRef(false)

  const liberar = useCallback(() => {
    detenerFlujo(local.current)
    local.current = null
    mediosRef.current = SIN_MEDIOS
    setFlujoLocal(null)
    setMedios(SIN_MEDIOS)
  }, [])

  useEffect(() => {
    if (!socket || !idSala) return
    const nuevo = crearControladorAv({
      socket, salaId: idSala,
      crearPeer: opciones => { if (!fabrica.current) throw new Error('simple-peer no está cargado'); return fabrica.current(opciones) },
      alCambiar: siguiente => {
        setVista(siguiente)
        // Sin sesión audiovisual no hay motivo para tener la cámara y el micrófono encendidos.
        if (siguiente.fase === 'error' || siguiente.fase === 'apagado') liberar()
      },
    })
    controlador.current = nuevo
    return () => { controlador.current = null; nuevo.destruir() }
  }, [socket, idSala, liberar])

  // La sala se confirma otra vez tras cada reconexión; entonces se vuelve a pedir el alta audiovisual si la persona sigue unida.
  useEffect(() => {
    if (estado === 'conectada') controlador.current?.alSalaConfirmada()
    else controlador.current?.alPerderConexion()
  }, [estado, socket])

  // Al salir de la página se apagan la cámara y el micrófono.
  useEffect(() => () => { detenerFlujo(local.current); local.current = null }, [])

  const unirse = useCallback(async () => {
    const actual = controlador.current
    if (!actual || ocupado.current) return
    ocupado.current = true
    setCapturando(true)
    setAviso('')
    try {
      const [captura, peer] = await Promise.all([capturarMedios(), cargarFabricaPeer()])
      if (controlador.current !== actual) { detenerFlujo(captura.flujo); return }
      fabrica.current = peer
      local.current = captura.flujo
      mediosRef.current = captura.medios
      setFlujoLocal(captura.flujo)
      setMedios(captura.medios)
      setAviso(textoProblemasMedios(captura.problemas))
      // Una pista que termina sola (se desconectó el dispositivo) se declara como no disponible.
      captura.flujo?.getTracks().forEach(pista => pista.addEventListener('ended', () => {
        if (controlador.current !== actual || local.current !== captura.flujo) return
        const tipo = pista.kind === 'video' ? 'camara' : 'microfono'
        mediosRef.current = { ...mediosRef.current, [tipo]: 'no-disponible' }
        setMedios(mediosRef.current)
        setAviso(`Se perdió ${tipo === 'camara' ? 'la cámara' : 'el micrófono'}. Sigues en la sala y puedes usar el chat.`)
        actual.declararMedios(mediosRef.current)
      }))
      actual.unirse(captura.flujo, captura.medios)
    } catch {
      setAviso('No pudimos preparar la cámara y el micrófono. Revisa tu conexión e intenta de nuevo. Sigues en la sala y puedes usar el chat.')
    } finally {
      ocupado.current = false
      setCapturando(false)
    }
  }, [])

  const salir = useCallback(() => {
    controlador.current?.salir()
    liberar()
    setAviso('')
  }, [liberar])

  // Con la sesión caída se vuelve a capturar y a pedir el alta; si solo falló un par, se reconstruye la sesión con las mismas pistas.
  const reintentar = useCallback(() => {
    if (!local.current || vista.fase === 'error') void unirse()
    else controlador.current?.reintentar()
  }, [unirse, vista.fase])

  const alternarSilencio = useCallback(() => setSilenciado(previo => !previo), [])

  return { vista, flujoLocal, medios, aviso, capturando, silenciado, unirse, salir, reintentar, alternarSilencio }
}
