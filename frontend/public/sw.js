// Programme gardé par le navigateur : il reçoit les notifications même quand Nexus est fermé.

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Safari retire l'autorisation si une notification reçue n'est pas affichée.
const mustAlwaysShow = /Safari/.test(navigator.userAgent) && !/Chrom|Android/.test(navigator.userAgent)

self.addEventListener('push', (event) => {
  const data = event.data?.json()
  if (!data) return

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      // La personne a déjà Nexus sous les yeux : le message s'y affiche tout seul.
      if (!mustAlwaysShow && windows.some((client) => client.focused)) return

      await self.registration.showNotification(data.title, {
        body: data.body,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        lang: 'fr',
        // Une seule notification par conversation, remplacée par la plus récente.
        tag: `conversation-${data.conversation_id}`,
        renotify: true,
        data: { path: `/c/${data.conversation_id}` },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const path = event.notification.data?.path ?? '/'

  event.waitUntil(
    (async () => {
      const [client] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (!client) return self.clients.openWindow(path)
      await client.focus()
      client.postMessage({ type: 'open', path })
    })(),
  )
})
