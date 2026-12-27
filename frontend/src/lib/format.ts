import type { Conversation, Message, ReplyPreview, User } from './types'

const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long' })
const shortDate = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: '2-digit' })
const longDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const longDateYear = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** Nombre de jours de calendrier entre une date et aujourd'hui. */
const daysAgo = (date: Date) => {
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  return Math.round((midnight(new Date()) - midnight(date)) / 86_400_000)
}

export const formatTime = (iso: string) => time.format(new Date(iso))

export function formatListDate(iso: string) {
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days <= 0) return time.format(date)
  if (days === 1) return 'Hier'
  return days < 7 ? capitalize(weekday.format(date)) : shortDate.format(date)
}

export function formatDay(iso: string) {
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days <= 0) return "Aujourd'hui"
  if (days === 1) return 'Hier'
  return capitalize((date.getFullYear() === new Date().getFullYear() ? longDate : longDateYear).format(date))
}

export function formatLastSeen(iso: string | null) {
  if (!iso) return 'Hors ligne'
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days <= 0) return `Vu à ${time.format(date)}`
  if (days === 1) return `Vu hier à ${time.format(date)}`
  return `Vu le ${shortDate.format(date)}`
}

const dayAndTime = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
export const formatExpiry = (iso: string) => dayAndTime.format(new Date(iso))

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`
}

export const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export const firstName = (user: Pick<User, 'name'>) => user.name.split(' ')[0]

export const otherMember = (conversation: Conversation, meId: number) =>
  conversation.type === 'direct' ? conversation.members.find((member) => member.id !== meId) : undefined

export const conversationTitle = (conversation: Conversation, meId: number) =>
  conversation.type === 'group' ? (conversation.name ?? 'Groupe') : (otherMember(conversation, meId)?.name ?? 'Compte supprimé')

/** Statut d'un de mes messages : dans un groupe, il faut que tout le monde l'ait reçu, puis lu. */
export function deliveryOf(message: Message, conversation: Conversation, meId: number): 'sent' | 'delivered' | 'read' {
  const others = conversation.members.filter((member) => member.id !== meId)
  const all = (key: 'last_read_message_id' | 'last_delivered_message_id') =>
    others.length > 0 && others.every((member) => (member[key] ?? 0) >= message.id)
  if (all('last_read_message_id')) return 'read'
  return all('last_delivered_message_id') ? 'delivered' : 'sent'
}

export function messagePreview(message: Message) {
  if (message.deleted) return 'Message supprimé'
  if (message.poll) return `Sondage : ${message.body}`
  if (message.body) return message.body
  if (message.attachments.length === 0) return ''
  if (message.attachments[0].voice) return 'Message vocal'
  const onlyImages = message.attachments.every((file) => file.is_image)
  if (message.attachments.length > 1) return `${message.attachments.length} ${onlyImages ? 'photos' : 'fichiers'}`
  return onlyImages ? 'Photo' : message.attachments[0].name
}

export const replyText = (reply: ReplyPreview) =>
  reply.deleted ? 'Message supprimé' : (reply.body ?? (reply.is_voice ? 'Message vocal' : reply.has_attachments ? 'Pièce jointe' : ''))

export const listNames = (names: string[]) => new Intl.ListFormat('fr-FR', { type: 'conjunction' }).format(names)

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Recherche sans tenir compte des accents ni des majuscules. */
export const matches = (text: string, query: string) => normalize(text).includes(normalize(query.trim()))
