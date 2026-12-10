import { Phone, Settings, Volume2 } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AvisosAv } from '../components/av/AvisosAv'
import { ControlesAv, SilenciarDemas } from '../components/av/ControlesAv'
import { AvisosPantalla, ControlPantalla } from '../components/av/ControlesPantalla'
import { AnunciosPresentacion, EscenarioPresentaciones } from '../components/av/EscenarioPresentaciones'
import { DescripcionControl } from '../components/av/DescripcionControl'
import { AnunciosSala } from '../components/chat/AnunciosSala'
import { ControlChat } from '../components/chat/ControlChat'
import { ChatSala } from '../components/chat/ChatSala'
import { ListaParticipantes } from '../components/chat/ListaParticipantes'
import { Button, ButtonLink } from '../components/common/Button'
import { CopiarIdSala } from '../components/common/CopiarIdSala'
import { Cargando, MensajeAviso, MensajeError } from '../components/common/Estados'
import { FondoSala } from '../components/layout/FondoSala'
import { AdministrarSala } from '../components/salas/AdministrarSala'
import { DistribucionSala } from '../components/salas/DistribucionSala'
import { DialogoSalirPresentando } from '../components/salas/DialogoSalirPresentando'
import { listarPresentaciones } from '../services/av'
import { focoAlRetirarControl } from '../services/focoAlRetirarControl'
import { useAuth } from '../context/auth'
import { useAudioRemoto } from '../hooks/useAudioRemoto'
import { useAudioVideo } from '../hooks/useAudioVideo'
import { useHistorialChat } from '../hooks/useHistorialChat'
import { useSala } from '../hooks/useSala'
import { useSalaEnVivo } from '../hooks/useSalaEnVivo'

// US-08: la sala se consulta por ID a la API, sea propia o de otra persona. El rol lo decide el servidor.
// US-10: dentro de la sala hay tres zonas: chat, participantes y acciones (compartir ID y, para el anfitrión, administrar).
// Diseño: pantalla completa, como una videollamada: recuadros al centro, barra de controles abajo y chat al costado.
// Paleta de la sala: fondo verde cafesito con doodles, paneles en cafés y superficies crema.
export function Sala() {
  const { id } = useParams()
  // Con «key» el estado de la sala (salida, nombre en vivo) no se arrastra al abrir otra sala.
  return <SalaAbierta key={id} id={id} />
}

function SalaAbierta({ id }: { id: string | undefined }) {
  const { sala, error, status, cargando, reintentar } = useSala(id)
  const { perfil } = useAuth()
  // 400 (ID inválido) y 404 (no existe) no mejoran al reintentar: se explican y se ofrece volver.
  const sinReintento = status === 400 || status === 404
  const navegar = useNavigate()
  const [confirmarSalida, setConfirmarSalida] = useState(false)
  const botonSalir = useRef<HTMLButtonElement>(null)
  const enlaceSalir = useRef<HTMLAnchorElement>(null)
  const botonPantalla = useRef<HTMLButtonElement>(null)
  const botonChat = useRef<HTMLButtonElement>(null)
  const tituloSala = useRef<HTMLHeadingElement>(null)
  const refActivarSonido = useCallback((boton: HTMLButtonElement | null) => {
    if (boton) return focoAlRetirarControl(boton, () => tituloSala.current)
  }, [])
  const [cambio, setCambio] = useState<{ id: string; nombre: string } | null>(null)
  const esAnfitrion = sala?.rol === 'administrador'
  const nombre = sala && cambio?.id === sala.id ? cambio.nombre : sala?.nombre ?? ''
  const salio = useRef(false)
  // Elimina quien es anfitrión (respuesta de la API) o lo avisa el servidor en tiempo real a quienes están dentro.
  function volverAlPanelPorEliminacion() {
    if (salio.current) return
    salio.current = true
    navegar('/dashboard', { replace: true, state: { avisoSala: { tipo: esAnfitrion ? 'eliminada-propia' : 'eliminada-por-anfitrion', nombre } } })
  }
  const { estado: conexion, mensaje: mensajeConexion, participantes, mensajes, anuncios, socket, enviarMensaje, incorporarMensajes, chatAbierto, sinLeer, alternarChat, cerrarChat } = useSalaEnVivo(sala?.id, {
    alEliminarSala: volverAlPanelPorEliminacion,
    alActualizarNombre: nuevo => { if (sala) setCambio({ id: sala.id, nombre: nuevo }) },
  })
  const historial = useHistorialChat(sala?.id, conexion, incorporarMensajes)
  // US-12: audio y video sobre la misma conexión de la sala.
  const av = useAudioVideo({ socket, idSala: sala?.id, estado: conexion })
  const audioRemoto = useAudioRemoto()
  const presentaciones = listarPresentaciones(av.vista, av.pantalla.flujo)
  const hayPresentaciones = presentaciones.length > 0
  const compartiendo = av.pantalla.fase === 'activa' || av.pantalla.fase === 'conectando'
  const bloqueoCamara = ['eligiendo', 'conectando', 'activa', 'deteniendo'].includes(av.pantalla.fase)
    ? 'La cámara conserva su estado mientras eliges o compartes pantalla.' : undefined
  const incompatibilidad = !av.admitePantalla
    ? 'Este navegador no permite iniciar una captura de pantalla. Puedes presentar desde un navegador compatible. Aquí sigues viendo y escuchando a los demás.'
    : av.disponible && !av.videoDisponible ? 'No pudimos preparar el emisor de video para compartir pantalla en este navegador.' : undefined
  const bloqueoPantalla = incompatibilidad ?? (!av.disponible ? 'Disponible cuando se conecten el audio y el video.'
    : av.capturando.camara ? 'Espera a que termine la solicitud de cámara.' : undefined)
  function detenerDesdeAviso() {
    botonPantalla.current?.focus()
    av.detenerPantalla()
  }
  function cerrarPanel() {
    cerrarChat()
    botonChat.current?.focus()
  }
  const volverAMisSalas = <ButtonLink to="/dashboard" variante="secundario">Volver a mis salas</ButtonLink>
  if (cargando || error || !sala) {
    return <section className="mx-auto max-w-3xl px-4 py-10">
      {volverAMisSalas}
      {cargando ? <><h1 className="mt-8 text-center">Abriendo la sala</h1><Cargando variante="pagina" detalle="Estamos abriendo la sala." /></>
        : <><h1 className="mt-8">{sinReintento ? 'Sala no disponible' : 'No pudimos abrir la sala'}</h1><div className="mt-6">{sinReintento
          ? <div role="alert" className="rounded-2xl bg-error-fondo p-4 text-error">{error}</div>
          : <MensajeError mensaje={error} onReintentar={reintentar} />}</div></>}
    </section>
  }
  const contenidoSalir = <>
    <Phone aria-hidden="true" size={20} className="rotate-[135deg] shrink-0" fill="currentColor" />
    <span className="max-lg:sr-only">Salir de la sala</span>
  </>
  return <section className="zona-oscura relative isolate flex h-dvh flex-col gap-2 overflow-hidden bg-cafesito p-2 text-papel sm:gap-3 sm:p-4">
    <FondoSala />
    <header className="zona-clara flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-2xl bg-papel px-3 py-2 text-texto shadow-papel sm:px-4 sm:py-3">
      <div className="min-w-0">
        <h1 ref={tituloSala} tabIndex={-1} className="entrada break-words text-[clamp(1.2rem,1.05rem+0.9vw,1.9rem)]">{nombre}</h1>
        <p className="text-sm text-texto-suave sm:text-base [@media(max-height:34rem)]:hidden">{esAnfitrion ? 'Eres administrador de esta sala.' : 'Estás en esta sala como participante.'}</p>
      </div>
      <div className={`min-w-0 ${chatAbierto ? 'max-lg:hidden' : ''}`}>
        <h2 className="text-base max-sm:sr-only">{esAnfitrion ? 'Comparte tu sala' : 'ID de la sala'}</h2>
        <p className="sr-only">{esAnfitrion ? 'Copia el ID para compartirlo con tus compañeros.' : 'Puedes copiar el ID para invitar a otras personas.'}</p>
        <CopiarIdSala id={sala.id} variante="compacto" />
      </div>
      {audioRemoto.bloqueado && <Button ref={refActivarSonido} variante="secundario" className="px-3 text-sm"
        onClick={audioRemoto.activar}>
        <Volume2 aria-hidden="true" size={18} />Activar sonido
      </Button>}
    </header>
    <div className="max-h-[min(26dvh,11rem)] shrink-0 space-y-1 overflow-y-auto [&:not(:has(>:not(.sr-only):not(:empty)))]:contents">
      {conexion === 'sin-conexion' && <MensajeAviso>{mensajeConexion} Si te pierdes un cambio de la sala, recarga la página.</MensajeAviso>}
      <AvisosAv vista={av.vista} aviso={av.aviso} anuncio={av.anuncio} capturando={av.capturando} onReintentar={av.reintentar} onReintentarMedios={av.reintentarMedios} />
      <AvisosPantalla pantalla={av.pantalla} incompatibilidad={incompatibilidad} detener={detenerDesdeAviso} bloqueo={bloqueoPantalla} restaurar={av.reintentar}
        reintentar={() => { if (!bloqueoPantalla) av.iniciarPantalla() }} />
      <AnunciosPresentacion presentaciones={presentaciones} />
    </div>
    <AnunciosSala anuncios={anuncios} />
    <DistribucionSala chatAbierto={chatAbierto} escenario={
      <div className={`escenario-sala min-h-0 min-w-0 overflow-x-hidden rounded-3xl border border-papel/15 bg-cafe-oscuro p-2 shadow-papel sm:p-3 ${hayPresentaciones ? 'overflow-y-auto lg:overflow-y-hidden' : 'overflow-y-hidden'}`}>
        <div className={hayPresentaciones
          ? 'grid min-w-0 gap-3 lg:h-full lg:min-h-0 lg:grid-rows-1 lg:grid-cols-[minmax(0,1fr)_clamp(10rem,22cqw,15rem)]'
          : 'h-full min-h-0'}>
          <EscenarioPresentaciones presentaciones={presentaciones} compacto={chatAbierto} />
          <div className={hayPresentaciones ? 'min-h-0 min-w-0' : 'h-full min-h-0 min-w-0'}>
            <ListaParticipantes presentando={hayPresentaciones} participantes={participantes} estado={conexion} miNombre={perfil?.username} miAvatar={perfil?.avatar} compacto={chatAbierto}
              av={{ vista: av.vista, flujoLocal: av.flujoLocal, silenciado: av.silenciado, medios: av.medios, capturando: av.capturando, registrarBloqueo: audioRemoto.registrar }}
              idSala={sala.id}
              acciones={av.vista.fase === 'activo' ? <SilenciarDemas silenciado={av.silenciado} compacto={hayPresentaciones || chatAbierto} enColumna={hayPresentaciones} onAlternar={av.alternarSilencio} /> : undefined} />
          </div>
        </div>
      </div>
    } chat={
      <ChatSala abierto={chatAbierto} cerrar={cerrarPanel} mensajes={mensajes} estado={conexion} enviar={enviarMensaje} historial={historial} />
    } />
    <div role="group" aria-label="Controles de la sala" className="zona-clara relative mx-auto flex w-full max-w-full shrink-0 items-center justify-center gap-2 rounded-2xl bg-papel p-2 text-texto shadow-papel max-[23rem]:gap-1 max-[23rem]:p-1 sm:w-fit sm:gap-3 lg:flex-wrap">
      <ControlesAv medios={av.medios} capturando={av.capturando} disponible={av.disponible}
        bloqueoCamara={bloqueoCamara} onCamara={av.alternarCamara} onMicrofono={av.alternarMicrofono}>
        <ControlPantalla pantalla={av.pantalla} bloqueo={bloqueoPantalla} iniciar={av.iniciarPantalla} detener={av.detenerPantalla} botonRef={botonPantalla} />
      </ControlesAv>
      <ControlChat abierto={chatAbierto} sinLeer={sinLeer} alternar={alternarChat} botonRef={botonChat} />
      {esAnfitrion && <div className="sm:border-l sm:border-borde-tarjeta sm:pl-3">
        <DescripcionControl texto="Cambia el nombre de la sala o elimínala.">
          {descripcion => <details className="relative">
            <summary {...descripcion} className="flex size-11 cursor-pointer list-none items-center justify-center gap-2 rounded-xl border-2 border-primario bg-papel text-base font-bold text-primario transition-[background-color] duration-200 hover:bg-hoja-claro motion-reduce:transition-none lg:size-auto lg:min-h-11 lg:px-6 lg:py-2 [&::-webkit-details-marker]:hidden">
              <Settings aria-hidden="true" size={20} className="shrink-0" /><span className="max-lg:sr-only">Administrar sala</span>
            </summary>
            <div className="zona-clara z-40 text-texto max-lg:fixed max-lg:inset-x-3 max-lg:bottom-24 max-lg:max-h-[calc(100dvh-8rem)] max-lg:overflow-y-auto lg:absolute lg:bottom-full lg:left-1/2 lg:mb-3 lg:w-[24rem] lg:-translate-x-1/2">
              <AdministrarSala id={sala.id} nombre={nombre}
                alActualizar={nuevo => setCambio({ id: sala.id, nombre: nuevo })}
                alEliminar={volverAlPanelPorEliminacion} />
            </div>
          </details>}
        </DescripcionControl>
      </div>}
      <div className="ml-1 border-l border-borde-tarjeta pl-2 max-[23rem]:pl-1 sm:ml-0 sm:pl-4">
        <DescripcionControl texto="Sales de la sala y se apagan tu cámara y tu micrófono.">
          {descripcion => compartiendo
            ? <Button {...descripcion} ref={botonSalir} variante="peligro" aria-haspopup="dialog"
              className="rounded-full! max-lg:size-11 max-lg:px-0" onClick={() => setConfirmarSalida(true)}>
              {contenidoSalir}
            </Button>
            : <ButtonLink {...descripcion} ref={enlaceSalir} to="/dashboard" variante="peligro" className="rounded-full! max-lg:size-11 max-lg:px-0">
              {contenidoSalir}
            </ButtonLink>}
        </DescripcionControl>
      </div>
    </div>
    {confirmarSalida && <DialogoSalirPresentando
      cancelar={() => { setConfirmarSalida(false); requestAnimationFrame(() => (botonSalir.current ?? enlaceSalir.current)?.focus()) }}
      confirmar={() => { av.detenerPantalla(); navegar('/dashboard') }} />}
  </section>
}
