import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { addMessage, dropConversation, keys, markDelivered, markRead, queryClient, refreshConversation, updateMessage } from '../lib/cache'
import { disconnectEcho, getEcho } from '../lib/echo'
import type { Message } from '../lib/types'
import { addOnline, removeOnline, setConnected, setOnline, startTyping, stopTyping, type Activity } from '../stores/presence'

type Person = { id: number }
type MessageEvent = { message: Message } | { message_id: number }

/** Un très long message arrive sous forme de référence : son contenu est alors demandé à l'API. */
const fullMessage = (event: MessageEvent) =>
  'message' in event ? event.message : api.get<Message>(`/messages/${event.message_id}`).catch(() => null)

/** Dit aux expéditeurs que leurs messages sont arrivés : leurs coches passent à deux. */
const confirmDelivery = (conversationId?: number) =>
  void api.post('/delivered', conversationId ? { conversation_id: conversationId } : {}).catch(() => {
    // Sans gravité : ce sera refait au prochain message ou à la prochaine ouverture.
  })

/** Connexion temps réel de la session : à utiliser une seule fois, dans l'écran principal. */
export function useRealtime(meId: number, visible: boolean) {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  useEffect(() => {
    navigateRef.current = navigate
  }, [navigate])

  useEffect(() => {
    const echo = getEcho()

    echo
      .private(`user.${meId}`)
      .listen('.message.created', async (event: MessageEvent) => {
        const message = await fullMessage(event)
        if (!message) return
        stopTyping(message.conversation_id, message.user.id)
        addMessage(message, meId)
        if (message.user.id !== meId) confirmDelivery(message.conversation_id)
      })
      .listen('.message.updated', async (event: MessageEvent) => {
        const message = await fullMessage(event)
        if (message) updateMessage(message)
      })
      .listen('.conversation.changed', (event: { conversation_id: number; reload?: boolean }) => {
        void refreshConversation(event.conversation_id)
        if (event.reload) void queryClient.invalidateQueries({ queryKey: keys.messages(event.conversation_id) })
      })
      .listen('.conversation.read', (event: { conversation_id: number; user_id: number; message_id: number }) =>
        markRead(event.conversation_id, event.user_id, event.message_id, meId),
      )
      .listen('.conversation.delivered', (event: { conversation_id: number; user_id: number; message_id: number }) =>
        markDelivered(event.conversation_id, event.user_id, event.message_id),
      )
      // Un appareil a été déconnecté à distance. Si c'est celui-ci, la réponse 401 ramène à la connexion.
      .listen('.sessions.revoked', () => void api.get('/user').catch(() => {}))
      .listen('.conversation.removed', (event: { conversation_id: number }) => {
        dropConversation(event.conversation_id)
        if (window.location.pathname === `/c/${event.conversation_id}`) navigateRef.current('/', { replace: true })
      })

    // Qui masque sa présence ne voit pas non plus celle des autres.
    if (visible) {
      echo
        .join('online')
        .here((people: Person[]) => setOnline(people.map((person) => person.id)))
        .joining((person: Person) => addOnline(person.id))
        .leaving((person: Person) => removeOnline(person.id))
    }

    const { connection } = echo.connector.pusher
    let wasConnected = false
    // On laisse 3 s avant d'afficher « Reconnexion » : une coupure brève ne doit pas clignoter.
    let warning = setTimeout(() => setConnected(false), 3000)

    const onStateChange = ({ current }: { current: string }) => {
      clearTimeout(warning)
      if (current !== 'connected') {
        warning = setTimeout(() => setConnected(false), 3000)
        return
      }
      setConnected(true)
      confirmDelivery()
      // Des messages ont pu arriver pendant la coupure.
      if (wasConnected) {
        void queryClient.invalidateQueries({ queryKey: keys.conversations })
        void queryClient.invalidateQueries({ queryKey: ['messages'] })
      }
      wasConnected = true
    }
    connection.bind('state_change', onStateChange)
    if (connection.state === 'connected') onStateChange({ current: 'connected' })

    return () => {
      clearTimeout(warning)
      connection.unbind('state_change', onStateChange)
      disconnectEcho()
      setConnected(true)
      setOnline([])
    }
  }, [meId, visible])
}

/** Rejoint la conversation ouverte et renvoie la fonction qui signale « j'écris ». */
export function useTyping(conversationId: number, meId: number) {
  const whisper = useRef<(activity: Activity) => void>(() => {})
  const lastSent = useRef(0)

  useEffect(() => {
    const echo = getEcho()
    const channel = echo.join(`conversation.${conversationId}`)
    channel.listenForWhisper('typing', (person: Person & { activity?: Activity }) => {
      if (person.id !== meId) startTyping(conversationId, person.id, person.activity === 'voice' ? 'voice' : 'text')
    })
    whisper.current = (activity) => channel.whisper('typing', { id: meId, activity })
    lastSent.current = 0

    return () => {
      whisper.current = () => {}
      echo.leave(`conversation.${conversationId}`)
    }
  }, [conversationId, meId])

  return useCallback((activity: Activity = 'text') => {
    if (Date.now() - lastSent.current < 2000) return
    lastSent.current = Date.now()
    whisper.current(activity)
  }, [])
}
