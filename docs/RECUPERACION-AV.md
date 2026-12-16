# Recuperación de conexiones AV

Un error ICE, cierre del peer o vencimiento de negociación reconstruye la sesión mediante av:detener y av:iniciar. Cada par nuevo obtiene identificadores nuevos del servidor; los snapshots retiran los anteriores y las señales de generaciones viejas se descartan.

El contrato del servidor admite una oferta/respuesta por par. Una solicitud de renegociación sobre un par ya conectado se resuelve reconstruyendo la sesión con las pistas actuales, en vez de reutilizar el par anterior. La cámara y el micrófono conservan sus pistas durante la recuperación; el hook detiene la presentación y restaura la pista de cámara al pasar a conectando.

Hay un reintento automático por acción de entrada o reintento manual. Si vuelve a fallar se muestra el error y se permite reintentar, evitando ciclos de reconexión. El chat y la presencia conservan su socket. Una retirada normal por snapshot o salida voluntaria no dispara recuperación.

Las pruebas simulan errores/cierres, cambio de identidad, descarte de señales antiguas y conservación del flujo. La comprobación con micrófonos, pantalla y cuatro dispositivos reales en redes distintas requiere evidencia adicional; STUN sin TURN no garantiza conexión a través de todas las redes.
