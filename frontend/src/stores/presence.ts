import { create } from 'zustand'

type Presence = {
  connected: boolean
  online: Set<number>
  /** Heure de départ des personnes vues en ligne pendant cette session. */
  lastSeen: Record<number, string>
  /** Personnes en train d'écrire dans la conversation ouverte. */
  typing: Record<number, number[]>
}

export const usePresence = create<Presence>(() => ({ connected: true, online: new Set(), lastSeen: {}, typing: {} }))

const { setState } = usePresence

export const setConnected = (connected: boolean) => setState({ connected })

export const setOnline = (ids: number[]) => setState({ online: new Set(ids) })

export const addOnline = (id: number) => setState((state) => ({ online: new Set(state.online).add(id) }))

export const removeOnline = (id: number) =>
  setState((state) => {
    const online = new Set(state.online)
    online.delete(id)
    return { online, lastSeen: { ...state.lastSeen, [id]: new Date().toISOString() } }
  })

const timers = new Map<string, ReturnType<typeof setTimeout>>()

export function stopTyping(conversationId: number, userId: number) {
  clearTimeout(timers.get(`${conversationId}:${userId}`))
  setState((state) => {
    const current = state.typing[conversationId]
    if (!current?.includes(userId)) return state
    return { typing: { ...state.typing, [conversationId]: current.filter((id) => id !== userId) } }
  })
}

/** Le signal est répété tant que la personne écrit : sans nouvelle pendant 4 s, on l'efface. */
export function startTyping(conversationId: number, userId: number) {
  const key = `${conversationId}:${userId}`
  clearTimeout(timers.get(key))
  timers.set(
    key,
    setTimeout(() => stopTyping(conversationId, userId), 4000),
  )
  setState((state) => {
    const current = state.typing[conversationId] ?? []
    return current.includes(userId) ? state : { typing: { ...state.typing, [conversationId]: [...current, userId] } }
  })
}
