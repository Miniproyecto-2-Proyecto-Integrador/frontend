import { useCallback, useEffect, useRef, useState } from 'react'
import { crearGestorMedios, ESTADO_LOCAL_INICIAL } from '../services/gestorMedios'
import type { EstadoLocal, GestorMedios } from '../services/gestorMedios'
import { admitePantalla, crearPistasMarcador } from '../services/medios'
import { crearControladorAv, VISTA_AV_INICIAL } from '../services/realtime/audioVideo'
import type { ControladorAv, FabricaPeer, VistaAv } from '../services/realtime/audioVideo'
import { cargarFabricaPeer } from '../services/realtime/peerSimple'
import type { EstadoConexion, SocketSala } from '../services/realtime/salaTiempoReal'

// US-12: audio y video de la sala. Al entrar se conecta en modo recepción (se ve y se oye a quien active cámara o micrófono);
// cámara y micrófono se encienden y apagan por separado y nunca dejan de recibir a los demás. Usa la conexión de la sala
// (no abre otra) y un fallo aquí nunca toca el chat ni la presencia.
export function useAudioVideo({ socket, idSala, estado }: { socket: SocketSala | null; idSala: string | undefined; estado: EstadoConexion }) {
  const [vista, setVista] = useState<VistaAv>(VISTA_AV_INICIAL)
  const [local, setLocal] = useState<EstadoLocal>(ESTADO_LOCAL_INICIAL)
  const [videoDisponible, setVideoDisponible] = useState(false)
  const [silenciado, setSilenciado] = useState(false)
  const controlador = useRef<ControladorAv | null>(null)
  const gestor = useRef<GestorMedios | null>(null)
  const fabrica = useRef<FabricaPeer | null>(null)

  useEffect(() => {
    if (!socket || !idSala) return
    const marcador = crearPistasMarcador()
    const envio = new MediaStream([marcador.camara, marcador.microfono].filter((p): p is MediaStreamTrack => !!p))
    const nuevoControlador = crearControladorAv({
      socket, salaId: idSala,
      crearPeer: opciones => { if (!fabrica.current) throw new Error('simple-peer no está cargado'); return fabrica.current(opciones) },
      // Sin sesión audiovisual (error o sala eliminada) se apagan la cámara y el micrófono.
      alCambiar: siguiente => {
        setVista(siguiente)
        setVideoDisponible(nuevoGestor.puedeCompartir())
        if (siguiente.fase === 'error' || siguiente.fase === 'apagado') nuevoGestor.liberar()
        else if (siguiente.fase === 'conectando') nuevoGestor.limpiarPantalla()
      },
    })
    const nuevoGestor = crearGestorMedios({ controlador: nuevoControlador, envio, marcador, alCambiar: setLocal })
    controlador.current = nuevoControlador
    gestor.current = nuevoGestor
    // El flujo de envío es el mismo para todos los pares: sus pistas cambian con replaceTrack, sin renegociar.
    cargarFabricaPeer().then(peer => {
      if (controlador.current !== nuevoControlador) return
      fabrica.current = peer
      nuevoControlador.unirse(envio, nuevoGestor.mediosActuales())
    }, () => nuevoGestor.avisar('No pudimos preparar la cámara y el micrófono. Revisa tu conexión y recarga la página. Sigues en la sala y puedes usar el chat.'))
    return () => {
      controlador.current = null
      gestor.current = null
      nuevoControlador.destruir()
      nuevoGestor.destruir()
      marcador.liberar()
    }
  }, [socket, idSala])

  // La sala se confirma otra vez tras cada reconexión; entonces se vuelve a pedir el alta audiovisual.
  useEffect(() => {
    if (estado === 'conectada') controlador.current?.alSalaConfirmada()
    else {
      gestor.current?.cancelarCapturas()
      controlador.current?.alPerderConexion()
      gestor.current?.limpiarPantalla()
    }
  }, [estado, socket])

  const iniciarPantalla = useCallback(() => { void gestor.current?.iniciarPantalla() }, [])
  const detenerPantalla = useCallback(() => { void gestor.current?.detenerPantalla() }, [])
  const alternarCamara = useCallback(() => { void gestor.current?.alternar('camara') }, [])
  const alternarMicrofono = useCallback(() => { void gestor.current?.alternar('microfono') }, [])
  const reintentar = useCallback(() => controlador.current?.reintentar(), [])
  const reintentarMedios = useCallback(() => controlador.current?.reintentarMedios(), [])
  const alternarSilencio = useCallback(() => setSilenciado(previo => !previo), [])

  return { vista, ...local, silenciado, admitePantalla: admitePantalla(), videoDisponible, iniciarPantalla, detenerPantalla, disponible: estado === 'conectada' && vista.fase === 'activo', alternarCamara, alternarMicrofono, reintentar, reintentarMedios, alternarSilencio }
}
