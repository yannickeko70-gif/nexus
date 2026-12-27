import { t } from '../i18n'
import { create } from 'zustand'
import { api, ApiError } from '../lib/api'
import { addMessage, updateMessage } from '../lib/cache'
import { demoReply } from '../lib/demo'
import { firstUrl } from '../lib/text'
import type { Account, Message, ReplyPreview, Voice } from '../lib/types'

export type OutgoingMessage = {
  client_id: string
  conversation_id: number
  body: string
  files: File[]
  voice: Voice | null
  reply_to: ReplyPreview | null
  created_at: string
  error: string | null
}

type Outbox = { items: OutgoingMessage[] }

/** Messages en cours d'envoi ou en échec. Ils restent à l'écran jusqu'à la réponse du serveur. */
export const useOutbox = create<Outbox>(() => ({ items: [] }))

const patch = (clientId: string, error: string | null) =>
  useOutbox.setState((state) => ({
    items: state.items.map((item) => (item.client_id === clientId ? { ...item, error } : item)),
  }))

export const discard = (clientId: string) => useOutbox.setState((state) => ({ items: state.items.filter((item) => item.client_id !== clientId) }))

async function deliver(item: OutgoingMessage, me: Account) {
  const form = new FormData()
  if (item.body) form.append('body', item.body)
  form.append('client_id', item.client_id)
  if (item.reply_to) form.append('reply_to_id', String(item.reply_to.id))
  if (item.voice) {
    form.append('voice[duration]', String(item.voice.duration))
    item.voice.waveform.forEach((level) => form.append('voice[waveform][]', String(level)))
  }
  item.files.forEach((file) => form.append('files[]', file))

  try {
    const message = await api.post<Message>(`/conversations/${item.conversation_id}/messages`, form)
    addMessage(message, me.id)
    discard(item.client_id)
    if (me.is_guest) void demoReply(item.conversation_id, me.id)
    else if (firstUrl(message.body)) void loadPreview(message)
  } catch (error) {
    patch(item.client_id, error instanceof ApiError ? error.message : t("L'envoi a échoué."))
  }
}

/** L'aperçu du lien arrive après le message. Un site qui n'en donne pas n'est pas une erreur. */
export const loadPreview = (message: Message) =>
  api.post<Message>(`/messages/${message.id}/preview`).then(
    (updated) => updated.link_preview && updateMessage(updated),
    () => {},
  )

// Envoi l'un après l'autre : les messages arrivent toujours dans l'ordre où ils ont été écrits.
let queue: Promise<void> = Promise.resolve()
const enqueue = (item: OutgoingMessage, me: Account) => {
  queue = queue.then(() => deliver(item, me))
}

export function send(draft: Pick<OutgoingMessage, 'conversation_id' | 'body' | 'files' | 'voice' | 'reply_to'>, me: Account) {
  const item: OutgoingMessage = {
    ...draft,
    client_id: newId(),
    created_at: new Date().toISOString(),
    error: null,
  }
  useOutbox.setState((state) => ({ items: [...state.items, item] }))
  enqueue(item, me)
}

export function retry(item: OutgoingMessage, me: Account) {
  patch(item.client_id, null)
  enqueue(item, me)
}

/** crypto.randomUUID n'existe pas en HTTP hors localhost (test sur téléphone via le réseau local). */
function newId() {
  if ('randomUUID' in crypto) return crypto.randomUUID()
  const bytes = (crypto as Crypto).getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
