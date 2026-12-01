// simple-peer se importa en su versión empaquetada para el navegador (incluye Buffer y process, que Vite no provee).
declare module 'simple-peer/simplepeer.min.js' {
  import Peer from 'simple-peer'
  export default Peer
}
