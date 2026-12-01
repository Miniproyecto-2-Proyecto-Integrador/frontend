import type { FabricaPeer, PeerAv } from './audioVideo'

// simple-peer se descarga solo cuando la persona se une a la llamada.
export async function cargarFabricaPeer(): Promise<FabricaPeer> {
  const { default: Peer } = await import('simple-peer/simplepeer.min.js')
  return ({ initiator, stream, config }) => new Peer({
    initiator, stream, config, trickle: true,
    // El servidor admite una sola oferta y una sola respuesta por par (no hay renegociación). Por eso quien inicia ofrece
    // recibir cámara y micrófono aunque no tenga pistas propias: si no, el otro extremo no podría enviar las suyas.
    // Estrategia por validar con navegadores reales (TS-03.md: iniciador sin pistas y receptor con pistas).
    offerOptions: { offerToReceiveAudio: true, offerToReceiveVideo: true },
  }) as unknown as PeerAv
}
