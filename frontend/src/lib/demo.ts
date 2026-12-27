import { api } from './api'
import { addMessage, keys, markDelivered, markRead, queryClient } from './cache'
import type { Conversation, Message } from './types'
import { startTyping, stopTyping } from '../stores/presence'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const latest = new Map<number, symbol>()

/** Démo : le contact fictif reçoit le message, le lit, écrit, puis répond. */
export async function demoReply(conversationId: number, meId: number) {
  const turn = Symbol('réponse')
  latest.set(conversationId, turn)
  // Un nouveau message du visiteur annule la réponse en cours et la recommence.
  const isCurrent = () => latest.get(conversationId) === turn

  const conversation = () => queryClient.getQueryData<Conversation[]>(keys.conversations)?.find((item) => item.id === conversationId)
  const step = (name: 'delivered' | 'read' | 'reply') =>
    api.post<{ message: Message | null }>('/demo/reply', { conversation_id: conversationId, step: name })

  try {
    for (const [delay, name, mark] of [
      [900, 'delivered', markDelivered],
      [1100, 'read', (id: number, user: number, message: number) => markRead(id, user, message, meId)],
    ] as const) {
      await wait(delay)
      if (!isCurrent()) return
      const current = conversation()
      await step(name)
      const last = current?.last_message?.id
      if (last) current.members.filter((member) => member.id !== meId).forEach((member) => mark(conversationId, member.id, last))
    }

    const current = conversation()
    const other = current?.type === 'direct' ? current.members.find((member) => member.id !== meId) : undefined
    if (other) startTyping(conversationId, other.id)
    await wait(2200)
    if (!isCurrent()) return
    const { message } = await step('reply')
    if (other) stopTyping(conversationId, other.id)
    if (message) addMessage(message, meId)
  } catch {
    // La réponse automatique n'est qu'un bonus : son échec ne gêne pas la discussion.
  }
}
