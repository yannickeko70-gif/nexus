import { useCallback, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { addMessage, dropConversation, keys, markDelivered, markRead, queryClient, refreshConversation, updateMessage } from '../lib/cache'
import { disconnectEcho, getEcho } from '../lib/echo'
import type { Message } from '../lib/types'
import { addOnline, removeOnline, setConnected, setOnline, startTyping, stopTyping } from '../stores/presence'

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
export function useRealtime(meId: number) {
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
      .listen('.conversation.changed', (event: { conversation_id: number }) => refreshConversation(event.conversation_id))
      .listen('.conversation.read', (event: { conversation_id: number; user_id: number; message_id: number }) =>
        markRead(event.conversation_id, event.user_id, event.message_id, meId),
      )
      .listen('.conversation.delivered', (event: { conversation_id: number; user_id: number; message_id: number }) =>
        markDelivered(event.conversation_id, event.user_id, event.message_id),
      )
      .listen('.conversation.removed', (event: { conversation_id: number }) => {
        dropConversation(event.conversation_id)
        if (window.location.pathname === `/c/${event.conversation_id}`) navigateRef.current('/', { replace: true })
      })

    echo
      .join('online')
      .here((people: Person[]) => setOnline(people.map((person) => person.id)))
      .joining((person: Person) => addOnline(person.id))
      .leaving((person: Person) => removeOnline(person.id))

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
  }, [meId])
}

/** Rejoint la conversation ouverte et renvoie la fonction qui signale « j'écris ». */
export function useTyping(conversationId: number, meId: number) {
  const whisper = useRef<() => void>(() => {})
  const lastSent = useRef(0)

  useEffect(() => {
    const echo = getEcho()
    const channel = echo.join(`conversation.${conversationId}`)
    channel.listenForWhisper('typing', (person: Person) => {
      if (person.id !== meId) startTyping(conversationId, person.id)
    })
    whisper.current = () => channel.whisper('typing', { id: meId })
    lastSent.current = 0

    return () => {
      whisper.current = () => {}
      echo.leave(`conversation.${conversationId}`)
    }
  }, [conversationId, meId])

  return useCallback(() => {
    if (Date.now() - lastSent.current < 2000) return
    lastSent.current = Date.now()
    whisper.current()
  }, [])
}
