import { useCallback, useState } from 'react'

export type RegistrarBloqueoAudio = (video: HTMLVideoElement, reintentar: (() => void) | null) => void

export function useAudioRemoto() {
  const [bloqueos, setBloqueos] = useState(new Map<HTMLVideoElement, () => void>())
  const registrar = useCallback<RegistrarBloqueoAudio>((video, reintentar) => {
    setBloqueos(anteriores => {
      if (reintentar ? anteriores.get(video) === reintentar : !anteriores.has(video)) return anteriores
      const nuevos = new Map(anteriores)
      if (reintentar) nuevos.set(video, reintentar)
      else nuevos.delete(video)
      return nuevos
    })
  }, [])
  return {
    bloqueado: bloqueos.size > 0,
    registrar,
    activar: () => { for (const reintentar of bloqueos.values()) reintentar() },
  }
}
