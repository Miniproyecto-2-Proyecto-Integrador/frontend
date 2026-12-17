import { Mail } from 'lucide-react'
import { PaginaPendiente } from '../components/common/PaginaPendiente'

export function Registro() {
  return <PaginaPendiente titulo="Crear cuenta" />
}
export function ElegirUsuario() {
  return <PaginaPendiente titulo="Elegir nombre de usuario" />
}
export function Panel() {
  return <PaginaPendiente titulo="Salas" />
}
export function Sala() {
  return <PaginaPendiente titulo="Sala" />
}
export function Ayuda() {
  return <section className="mx-auto max-w-5xl px-4 py-10 sm:py-14">
    <header className="max-w-3xl">
      <h1 className="entrada">Ayuda</h1>
      <p className="mt-3 text-lg text-texto-suave">Guías rápidas para usar TertuliApp y estudiar con tu grupo.</p>
    </header>

    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      <article className="rounded-2xl border border-borde-tarjeta bg-papel p-5 shadow-papel">
        <h2 className="text-xl font-bold">Crear o unirse a una sala</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-texto-suave">
          <li>En «Salas», selecciona «Crear sala» y escribe un nombre.</li>
          <li>Para invitar a tu grupo, copia y comparte el ID de la sala.</li>
          <li>Para entrar a otra sala, selecciona «Unirme a una sala» e ingresa el ID que te dieron.</li>
        </ol>
      </article>

      <article className="rounded-2xl border border-borde-tarjeta bg-papel p-5 shadow-papel">
        <h2 className="text-xl font-bold">Usar el chat y los controles</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-texto-suave">
          <li>Abre «Chat» para leer y enviar mensajes.</li>
          <li>Usa los botones del micrófono y la cámara para activarlos o apagarlos.</li>
          <li>Selecciona «Compartir pantalla» para mostrar una pantalla, ventana o pestaña.</li>
          <li>Al terminar, selecciona «Salir de la sala».</li>
        </ul>
      </article>

      <article className="rounded-2xl border border-borde-tarjeta bg-papel p-5 shadow-papel">
        <h2 className="text-xl font-bold">Editar tu perfil</h2>
        <p className="mt-3 text-texto-suave">Abre «Mi perfil» desde el menú para actualizar tus datos y avatar.</p>
      </article>

      <article className="rounded-2xl border border-borde-tarjeta bg-papel p-5 shadow-papel">
        <h2 className="text-xl font-bold">Si algo no funciona</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-texto-suave">
          <li>Si no funciona la cámara o el micrófono, revisa que el navegador tenga permiso para usarlos.</li>
          <li>Si no puedes unirte, verifica que el ID tenga 8 caracteres y vuelve a ingresarlo.</li>
          <li>Para compartir pantalla, usa un navegador que permita iniciar esa función.</li>
        </ul>
      </article>
    </div>

    <section aria-labelledby="contacto-ayuda" className="mt-10 rounded-3xl border border-borde-tarjeta bg-hoja-suave p-5 sm:p-7">
      <div className="flex items-center gap-3">
        <Mail aria-hidden="true" size={24} className="shrink-0 text-primario" />
        <div>
          <h2 id="contacto-ayuda" className="text-2xl font-bold">Contáctanos</h2>
          <p className="mt-1 text-texto-suave">Escríbenos si necesitas ayuda con la aplicación.</p>
        </div>
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:Manuela.moncada@correounivalle.edu.co">Manuela.moncada@correounivalle.edu.co</a></li>
        <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:valeria.zamudio@correounivalle.edu.co">valeria.zamudio@correounivalle.edu.co</a></li>
        <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:samuel.banguero@correounivalle.edu.co">samuel.banguero@correounivalle.edu.co</a></li>
        <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:juan.rodriguez.lozano@correounivalle.edu.co">juan.rodriguez.lozano@correounivalle.edu.co</a></li>
      </ul>
    </section>
  </section>
}
export function Accesibilidad() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:py-14">
      <header className="max-w-3xl">
        <h1 className="entrada">Declaración de accesibilidad</h1>
        <p className="mt-3 text-lg text-texto-suave">
          En TertuliApp queremos que todas las personas puedan estudiar y conversar en grupo,
          incluidas las personas que usan teclado o tecnologías de asistencia.
        </p>
      </header>

      <div className="mt-8 space-y-8">
        <section aria-labelledby="estandar-accesibilidad">
          <h2 id="estandar-accesibilidad" className="text-2xl font-bold">Estándar y estado</h2>
          <p className="mt-2 text-texto-suave">
            Tomamos como referencia las Pautas de Accesibilidad para el Contenido Web (WCAG) 2.2,
            niveles A y AA, para diseñar una experiencia clara y perceptible para todas las personas.
          </p>
        </section>

        <section aria-labelledby="medidas-accesibilidad">
          <h2 id="medidas-accesibilidad" className="text-2xl font-bold">Medidas de accesibilidad</h2>
          <p className="mt-2 text-texto-suave">La aplicación incorpora, entre otras, estas medidas:</p>
          <ul className="mt-3 list-disc space-y-2 pl-6 text-texto-suave">
            <li>Idioma español declarado y títulos de página que identifican cada sección.</li>
            <li>Enlace para saltar al contenido principal y navegación mediante teclado.</li>
            <li>Indicadores visibles de foco para reconocer qué elemento está seleccionado.</li>
            <li>Etiquetas y nombres accesibles en controles, formularios y elementos de audio y video.</li>
            <li>Avisos accesibles para algunos cambios de estado, como mensajes y controles de medios.</li>
          </ul>
        </section>

        <section aria-labelledby="comentarios-accesibilidad">
          <h2 id="comentarios-accesibilidad" className="text-2xl font-bold">Comentarios y contacto</h2>
          <p className="mt-2 text-texto-suave">
            Si encuentras una barrera o necesitas ayuda para usar TertuliApp, cuéntanos qué
            pantalla estabas usando y qué pasó. Puedes escribirnos a cualquiera de estos correos:
          </p>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:Manuela.moncada@correounivalle.edu.co">Manuela.moncada@correounivalle.edu.co</a></li>
            <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:valeria.zamudio@correounivalle.edu.co">valeria.zamudio@correounivalle.edu.co</a></li>
            <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:samuel.banguero@correounivalle.edu.co">samuel.banguero@correounivalle.edu.co</a></li>
            <li><a className="break-all font-bold text-bosque underline underline-offset-4 hover:text-primario" href="mailto:juan.rodriguez.lozano@correounivalle.edu.co">juan.rodriguez.lozano@correounivalle.edu.co</a></li>
          </ul>
        </section>
      </div>
    </article>
  )
}
