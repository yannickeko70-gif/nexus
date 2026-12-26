export type User = {
  id: number
  name: string
  username: string
  bio: string | null
  avatar_url: string | null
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

export type Account = User & { email: string; realtime: Realtime }

export type Member = User & {
  role: 'admin' | 'member'
  last_read_message_id: number | null
}

export type Attachment = {
  id: number
  name: string
  mime: string
  size: number
  width: number | null
  height: number | null
  is_image: boolean
  url: string
}

export type ReplyPreview = {
  id: number
  body: string | null
  user_name: string
  has_attachments: boolean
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
  edited_at: string | null
  deleted: boolean
  created_at: string
}

export type MessagePage = { data: Message[]; next_before: number | null }

export type Conversation = {
  id: number
  type: 'direct' | 'group'
  name: string | null
  members: Member[]
  last_message: Message | null
  unread_count: number
  last_message_at: string
}
