export type User = {
  id: number
  name: string
  username: string
  bio: string | null
  avatar_url: string | null
  /** Contact fictif ou visiteur de la démo. */
  is_demo: boolean
  last_seen_at: string | null
}

export type Realtime = {
  driver: string
  key: string | null
  cluster: string | null
  host: string | null
  port: number | string | null
  scheme: string | null
}

export type Account = User & {
  email: string
  is_guest: boolean
  hide_last_seen: boolean
  hide_read: boolean
  push_key: string | null
  realtime: Realtime
}

export type Member = User & {
  role: 'admin' | 'member'
  last_read_message_id: number | null
  /** Faux si l'un de nous deux masque ses confirmations de lecture. */
  read_receipts: boolean
  last_delivered_message_id: number | null
}

/** « waveform » : hauteur des barres du message vocal, de 0 à 100. */
export type Voice = { duration: number; waveform: number[] }

export type Attachment = {
  id: number
  name: string
  mime: string
  size: number
  width: number | null
  height: number | null
  is_image: boolean
  voice: Voice | null
  url: string
}

export type ReplyPreview = {
  id: number
  body: string | null
  user_name: string
  has_attachments: boolean
  is_voice: boolean
  deleted: boolean
}

export type Message = {
  id: number
  conversation_id: number
  client_id: string | null
  type: 'text' | 'system'
  body: string | null
  user: User
  reply_to: ReplyPreview | null
  attachments: Attachment[]
  reactions: { emoji: string; user_ids: number[] }[]
  forwarded: boolean
  edited_at: string | null
  deleted: boolean
  created_at: string
}

/** Fichier vu depuis la galerie d'une conversation. */
export type MediaItem = Attachment & { message_id: number; user_name: string; created_at: string }

export type MessagePage = { data: Message[]; next_before: number | null }

export type Conversation = {
  id: number
  type: 'direct' | 'group'
  name: string | null
  description: string | null
  avatar_url: string | null
  members: Member[]
  last_message: Message | null
  pinned: boolean
  muted: boolean
  write_block: 'blocked_by_me' | 'unavailable' | null
  unread_count: number
  last_message_at: string
}
