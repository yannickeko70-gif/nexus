import Echo from 'laravel-echo'
import Pusher from 'pusher-js'
import { api } from './api'
import type { Realtime } from './types'

let config: Realtime | null = null

/** L'API indique où se connecter : Pusher en ligne, Reverb en local. */
export const configureEcho = (realtime: Realtime) => {
  config = realtime
}

const connection = () => {
  if (config?.driver === 'pusher') {
    return { broadcaster: 'pusher' as const, cluster: config.cluster ?? 'eu', forceTLS: true }
  }
  const port = Number(config?.port ?? 8080)
  return {
    broadcaster: 'reverb' as const,
    wsHost: config?.host ?? window.location.hostname,
    wsPort: port,
    wssPort: port,
    forceTLS: config?.scheme === 'https',
  }
}

const create = () =>
  new Echo<'reverb' | 'pusher'>({
    ...connection(),
    Pusher,
    key: config?.key ?? '',
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel: { name: string }) => ({
      authorize: (socket_id: string, callback: (error: Error | null, data: any) => void) => {
        api
          .post('/broadcasting/auth', { socket_id, channel_name: channel.name })
          .then((data) => callback(null, data))
          .catch((error: Error) => callback(error, null))
      },
    }),
  })

let instance: ReturnType<typeof create> | null = null

export const getEcho = () => (instance ??= create())

export const socketId = () => instance?.socketId() ?? null

export const disconnectEcho = () => {
  instance?.disconnect()
  instance = null
}
