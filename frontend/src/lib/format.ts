import { locale, t } from '../i18n'
import { systemText } from '../i18n/system'
import type { Conversation, Message, ReplyPreview, User } from './types'

const language = locale === 'en' ? 'en-GB' : 'fr-FR'

const time = new Intl.DateTimeFormat(language, { hour: '2-digit', minute: '2-digit' })
const weekday = new Intl.DateTimeFormat(language, { weekday: 'long' })
const shortDate = new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit', year: '2-digit' })
const longDate = new Intl.DateTimeFormat(language, { weekday: 'long', day: 'numeric', month: 'long' })
const longDateYear = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', year: 'numeric' })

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
  if (days === 1) return t('Hier')
  return days < 7 ? capitalize(weekday.format(date)) : shortDate.format(date)
}

export function formatDay(iso: string) {
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days <= 0) return t("Aujourd'hui")
  if (days === 1) return t('Hier')
  return capitalize((date.getFullYear() === new Date().getFullYear() ? longDate : longDateYear).format(date))
}

/** Le jour, au milieu d'une phrase : « hier », « vendredi 26 décembre ». L'anglais garde la majuscule des jours. */
export const relativeDay = (iso: string) => {
  const day = formatDay(iso)
  return locale === 'fr' || daysAgo(new Date(iso)) <= 1 ? day.toLowerCase() : day
}

export function formatLastSeen(iso: string | null) {
  if (!iso) return t('Hors ligne')
  const date = new Date(iso)
  const days = daysAgo(date)
  if (days <= 0) return t('Vu à {0}', time.format(date))
  if (days === 1) return t('Vu hier à {0}', time.format(date))
  return t('Vu le {0}', shortDate.format(date))
}

const dayAndTime = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
export const formatExpiry = (iso: string) => dayAndTime.format(new Date(iso))

const megabytes = new Intl.NumberFormat(language, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function formatSize(bytes: number) {
  if (bytes < 1024) return t('{0} o', bytes)
  if (bytes < 1024 * 1024) return t('{0} Ko', Math.round(bytes / 1024))
  return t('{0} Mo', megabytes.format(bytes / 1024 / 1024))
}

export const formatDuration = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export const firstName = (user: Pick<User, 'name'>) => user.name.split(' ')[0]

export const otherMember = (conversation: Conversation, meId: number) =>
  conversation.type === 'direct' ? conversation.members.find((member) => member.id !== meId) : undefined

export const conversationTitle = (conversation: Conversation, meId: number) =>
  conversation.type === 'group' ? (conversation.name ?? t('Groupe')) : (otherMember(conversation, meId)?.name ?? t('Compte supprimé'))

/** Statut d'un de mes messages : dans un groupe, il faut que tout le monde l'ait reçu, puis lu. */
export function deliveryOf(message: Message, conversation: Conversation, meId: number): 'sent' | 'delivered' | 'read' {
  const others = conversation.members.filter((member) => member.id !== meId)
  const all = (key: 'last_read_message_id' | 'last_delivered_message_id') =>
    others.length > 0 && others.every((member) => (member[key] ?? 0) >= message.id)
  if (all('last_read_message_id')) return 'read'
  return all('last_delivered_message_id') ? 'delivered' : 'sent'
}

export function messagePreview(message: Message) {
  if (message.type === 'system') return systemText(message.body)
  if (message.deleted) return t('Message supprimé')
  if (message.poll) return t('Sondage : {0}', message.body ?? '')
  if (message.body) return message.body
  if (message.attachments.length === 0) return ''
  if (message.attachments[0].voice) return t('Message vocal')
  const onlyImages = message.attachments.every((file) => file.is_image)
  if (message.attachments.length > 1) return `${message.attachments.length} ${onlyImages ? 'photos' : 'fichiers'}`
  return onlyImages ? t('Photo') : message.attachments[0].name
}

export const replyText = (reply: ReplyPreview) =>
  reply.deleted ? t('Message supprimé') : (reply.body ?? (reply.is_voice ? t('Message vocal') : reply.has_attachments ? t('Pièce jointe') : ''))

export const listNames = (names: string[]) => new Intl.ListFormat(language, { type: 'conjunction' }).format(names)

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

/** Recherche sans tenir compte des accents ni des majuscules. */
export const matches = (text: string, query: string) => normalize(text).includes(normalize(query.trim()))
