import type { FabricaPeer, PeerAv } from './audioVideo'

// simple-peer se descarga solo cuando la persona se une a la llamada.
export async function cargarFabricaPeer(): Promise<FabricaPeer> {
  const { default: Peer } = await import('simple-peer/simplepeer.min.js')
  return ({ initiator, stream, config }) => {
    const peer = new Peer({
      initiator, stream, config, trickle: true,
      // El servidor admite una oferta y una respuesta por par. Quien inicia ofrece recibir ambos medios.
      offerOptions: { offerToReceiveAudio: true, offerToReceiveVideo: true },
    }) as unknown as PeerAv & { _senderMap: Map<MediaStreamTrack, Map<MediaStream, RTCRtpSender>> }
    // simple-peer no devuelve la promesa nativa. La presentación necesita saber si cada emisor aceptó el cambio.
    peer.reemplazarVideo = async (anterior, nueva, flujo) => {
      // Un par creado a mitad del cambio puede haber nacido con la pista nueva.
      const mapa = peer._senderMap.get(anterior) ?? peer._senderMap.get(nueva)
      const sender = mapa?.get(flujo)
      if (!mapa || !sender) throw new Error('No se encontró el emisor de video.')
      if (sender.track !== nueva) await sender.replaceTrack(nueva)
      peer._senderMap.set(nueva, mapa)
    }
    return peer
  }
}
