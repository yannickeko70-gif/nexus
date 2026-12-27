import type { Message } from './types'

export const firstUrl = (text: string | null) => text?.match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? null

export type TextPart = { type: 'text'; text: string } | { type: 'link'; text: string } | { type: 'mention'; text: string; userId: number }

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Découpe un message en texte, liens et mentions. Seules les mentions reconnues par le serveur sont mises en avant. */
export function splitText(body: string, mentions: Message['mentions']): TextPart[] {
  const names = mentions.map((mention) => escape(mention.username)).sort((a, b) => b.length - a.length)
  const link = String.raw`https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]}'»]`
  const pattern = new RegExp(names.length > 0 ? `(${link})|(?<![\\w@.])@(${names.join('|')})(?!\\w)` : `(${link})`, 'gi')

  const parts: TextPart[] = []
  let end = 0
  for (const match of body.matchAll(pattern)) {
    if (match.index > end) parts.push({ type: 'text', text: body.slice(end, match.index) })
    const mention = match[2] ? mentions.find((item) => item.username === match[2].toLowerCase()) : undefined
    parts.push(mention ? { type: 'mention', text: match[0], userId: mention.id } : { type: 'link', text: match[0] })
    end = match.index + match[0].length
  }
  if (end < body.length) parts.push({ type: 'text', text: body.slice(end) })
  return parts
}
