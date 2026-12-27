import { QueryClient, type InfiniteData } from '@tanstack/react-query'
import { api } from './api'
import type { Conversation, Message, MessagePage } from './types'

export const queryClient = new QueryClient({
  defaultOptions: {
    // Le temps réel tient les données à jour : inutile de recharger à chaque retour sur l'onglet.
    queries: { staleTime: Infinity, retry: 1, refetchOnWindowFocus: false },
  },
})

export const keys = {
  me: ['me'] as const,
  stars: ['stars'] as const,
  conversations: ['conversations'] as const,
  messages: (conversationId: number) => ['messages', conversationId] as const,
}

type MessageCache = InfiniteData<MessagePage, number | null>

const byRecent = (a: Conversation, b: Conversation) =>
  Number(b.pinned) - Number(a.pinned) || b.last_message_at.localeCompare(a.last_message_at) || b.id - a.id

function patchConversations(update: (list: Conversation[]) => Conversation[]) {
  queryClient.setQueryData<Conversation[]>(keys.conversations, (list) => list && update(list).sort(byRecent))
}

export const putConversation = (conversation: Conversation) =>
  patchConversations((list) => [conversation, ...list.filter((item) => item.id !== conversation.id)])

export function dropConversation(id: number) {
  patchConversations((list) => list.filter((item) => item.id !== id))
  queryClient.removeQueries({ queryKey: keys.messages(id) })
}

export async function refreshConversation(id: number) {
  try {
    putConversation(await api.get<Conversation>(`/conversations/${id}`))
  } catch {
    // Conversation quittée entre-temps : l'événement « conversation.removed » s'en charge.
  }
}

/** Remplace un message déjà affiché, et met à jour les réponses qui le citent. */
function replaceIn(page: MessagePage, message: Message): MessagePage {
  return {
    ...page,
    data: page.data.map((item) => {
      if (item.id === message.id) return message
      if (item.reply_to?.id !== message.id) return item
      return {
        ...item,
        reply_to: {
          ...item.reply_to,
          body: message.body,
          deleted: message.deleted,
          has_attachments: message.attachments.length > 0,
          is_voice: message.attachments.some((file) => file.voice),
        },
      }
    }),
  }
}

export function addMessage(message: Message, meId: number) {
  const key = keys.messages(message.conversation_id)
  const query = queryClient.getQueryCache().find({ queryKey: key })

  // Un chargement est en cours : sa réponse peut ignorer ce message, on recharge ensuite.
  if (query?.state.fetchStatus === 'fetching') {
    void Promise.resolve(query.promise)
      .catch(() => {})
      .then(() => queryClient.invalidateQueries({ queryKey: key }))
  }

  queryClient.setQueryData<MessageCache>(key, (cache) => {
    if (!cache) return cache
    if (cache.pages.some((page) => page.data.some((item) => item.id === message.id))) return cache
    const [first, ...rest] = cache.pages
    const data = [message, ...first.data].sort((a, b) => b.id - a.id)
    return { ...cache, pages: [{ ...first, data }, ...rest] }
  })

  const list = queryClient.getQueryData<Conversation[]>(keys.conversations)
  if (list && !list.some((item) => item.id === message.conversation_id)) {
    void refreshConversation(message.conversation_id)
    return
  }

  patchConversations((items) =>
    items.map((item) => {
      if (item.id !== message.conversation_id || (item.last_message?.id ?? 0) >= message.id) return item
      const mine = message.user.id === meId
      return {
        ...item,
        last_message: message,
        last_message_at: message.created_at,
        unread_count: mine || message.type === 'system' ? item.unread_count : item.unread_count + 1,
        members: message.type === 'system' ? item.members : withRead(item, message.user.id, message.id),
      }
    }),
  )
}

export function updateMessage(message: Message) {
  queryClient.setQueryData<MessageCache>(
    keys.messages(message.conversation_id),
    (cache) => cache && { ...cache, pages: cache.pages.map((page) => replaceIn(page, message)) },
  )
  patchConversations((list) => list.map((item) => (item.last_message?.id === message.id ? { ...item, last_message: message } : item)))
  // Un message non lu vient peut-être d'être supprimé : le serveur recalcule le compteur.
  if (message.deleted) void refreshConversation(message.conversation_id)
  queryClient.setQueryData<Message[]>(keys.stars, (stars) =>
    stars?.flatMap((item) => (item.id !== message.id ? [item] : message.deleted ? [] : [message])),
  )
}

const withRead = (conversation: Conversation, userId: number, messageId: number) =>
  conversation.members.map((member) =>
    member.id === userId && (member.last_read_message_id ?? 0) < messageId
      ? {
          ...member,
          last_read_message_id: member.read_receipts ? messageId : member.last_read_message_id,
          last_delivered_message_id: Math.max(member.last_delivered_message_id ?? 0, messageId),
        }
      : member,
  )

export function markDelivered(conversationId: number, userId: number, messageId: number) {
  patchConversations((list) =>
    list.map((item) =>
      item.id === conversationId
        ? {
            ...item,
            members: item.members.map((member) =>
              member.id === userId && (member.last_delivered_message_id ?? 0) < messageId
                ? { ...member, last_delivered_message_id: messageId }
                : member,
            ),
          }
        : item,
    ),
  )
}

export function markRead(conversationId: number, userId: number, messageId: number, meId: number) {
  patchConversations((list) =>
    list.map((item) =>
      item.id === conversationId
        ? {
            ...item,
            members: withRead(item, userId, messageId),
            unread_count: userId === meId && messageId >= (item.last_message?.id ?? 0) ? 0 : item.unread_count,
          }
        : item,
    ),
  )
}
