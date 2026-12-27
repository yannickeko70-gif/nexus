import { useEffect } from 'react'
import { dropExpired } from '../lib/cache'

/** Retire de l'écran les messages éphémères arrivés à leur terme, sans attendre un rechargement. */
export function useExpiry() {
  useEffect(() => {
    dropExpired()
    const timer = setInterval(dropExpired, 20_000)
    // Un téléphone en veille arrête les minuteries : on vérifie aussi au réveil.
    document.addEventListener('visibilitychange', dropExpired)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', dropExpired)
    }
  }, [])
}
