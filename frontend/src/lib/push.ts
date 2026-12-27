import { t } from '../i18n'
import { api } from './api'

const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** L'appli est ouverte depuis l'écran d'accueil, et non dans un onglet. */
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

const isApple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

export type PushState = 'on' | 'off' | 'denied' | 'needs-install' | 'unsupported'

export async function pushState(): Promise<PushState> {
  // Sur iPhone, Apple n'autorise les notifications qu'aux applis de l'écran d'accueil.
  if (isApple && !isInstalled()) return 'needs-install'
  if (!supported) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const registration = await navigator.serviceWorker.getRegistration()
  const subscription = await registration?.pushManager.getSubscription()
  return Notification.permission === 'granted' && subscription ? 'on' : 'off'
}

const toBytes = (key: string) => {
  const text = atob(key.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(text, (character) => character.charCodeAt(0))
}

const sameKey = (current: ArrayBuffer | null | undefined, key: Uint8Array) => {
  if (!current) return false
  const bytes = new Uint8Array(current)
  return bytes.length === key.length && bytes.every((byte, index) => byte === key[index])
}

async function subscribe(publicKey: string) {
  const registration = await navigator.serviceWorker.ready
  const key = toBytes(publicKey)
  let subscription = await registration.pushManager.getSubscription()

  // Les clés du serveur ont changé : l'ancien abonnement ne recevrait plus rien.
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await subscription.unsubscribe()
    subscription = null
  }
  try {
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  } catch {
    throw new Error(t("Les notifications n'ont pas pu être activées. Ferme Nexus, rouvre-le, puis réessaie."))
  }
  await api.post('/push', subscription.toJSON())
}

/** À appeler au clic : le navigateur demande alors l'autorisation. */
export async function enablePush(publicKey: string): Promise<PushState> {
  if ((await Notification.requestPermission()) !== 'granted') return pushState()
  await subscribe(publicKey)
  return 'on'
}

/** À chaque ouverture : le navigateur peut avoir renouvelé l'abonnement entre-temps. */
export async function refreshPush(publicKey: string) {
  if ((await pushState()) === 'on') await subscribe(publicKey)
}

export async function disablePush() {
  if (!supported) return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (!subscription) return
    await api.delete('/push', { endpoint: subscription.endpoint })
    await subscription.unsubscribe()
  } catch {
    // Le serveur oubliera l'appareil à la prochaine notification refusée.
  }
}

/** Retire les notifications d'une conversation qu'on vient de lire. */
export async function clearNotifications(conversationId: number) {
  if (!supported) return
  const registration = await navigator.serviceWorker.getRegistration()
  const shown = await registration?.getNotifications({ tag: `conversation-${conversationId}` })
  shown?.forEach((notification) => notification.close())
}
