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
        mentioned: item.mentioned || (!mine && message.mentions.some((mention) => mention.id === meId)),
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
  patchConversations((list) =>
    list.map((item) =>
      item.id === message.conversation_id
        ? {
            ...item,
            last_message: item.last_message?.id === message.id ? message : item.last_message,
            pinned_message: item.pinned_message?.id === message.id ? (message.deleted ? null : message) : item.pinned_message,
          }
        : item,
    ),
  )
  // Un message non lu vient peut-être d'être supprimé : le serveur recalcule le compteur.
  if (message.deleted) void refreshConversation(message.conversation_id)
  queryClient.setQueryData<Message[]>(keys.stars, (stars) =>
    stars?.flatMap((item) => (item.id !== message.id ? [item] : message.deleted ? [] : [message])),
  )
}

const isExpired = (message: Message | null) => !!message?.expires_at && Date.parse(message.expires_at) <= Date.now()

/** Oublie les messages éphémères arrivés à leur terme. */
export function dropExpired() {
  for (const [key, cache] of queryClient.getQueriesData<MessageCache>({ queryKey: ['messages'] })) {
    if (!cache?.pages.some((page) => page.data.some(isExpired))) continue
    queryClient.setQueryData<MessageCache>(key, {
      ...cache,
      pages: cache.pages.map((page) => ({ ...page, data: page.data.filter((message) => !isExpired(message)) })),
    })
  }
  queryClient.setQueryData<Message[]>(keys.stars, (stars) => (stars?.some(isExpired) ? stars.filter((message) => !isExpired(message)) : stars))
  // Le serveur donne le nouveau dernier message, et les compteurs à jour.
  queryClient
    .getQueryData<Conversation[]>(keys.conversations)
    ?.filter((item) => isExpired(item.last_message) || isExpired(item.pinned_message))
    .forEach((item) => void refreshConversation(item.id))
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
            ...(userId === meId && messageId >= (item.last_message?.id ?? 0) ? { unread_count: 0, mentioned: false } : {}),
          }
        : item,
    ),
  )
}
