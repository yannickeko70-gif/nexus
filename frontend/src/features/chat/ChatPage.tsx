import { ArrowLeft, Info } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Avatar, Confirm, GroupAvatar, IconButton, Logo } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { useTyping } from '../../hooks/useRealtime'
import { api } from '../../lib/api'
import { updateMessage } from '../../lib/cache'
import { conversationTitle, formatLastSeen, otherMember } from '../../lib/format'
import type { Conversation, Message } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notifyError } from '../../stores/ui'
import { Composer, type ComposerHandle, type ComposerMode } from './Composer'
import { DetailsPanel } from './DetailsPanel'
import { MessageList } from './MessageList'

export function EmptyChat() {
  return (
    <div className="grid h-full place-content-center justify-items-center gap-4 p-8 text-center">
      <Logo size={72} />
      <h2 className="text-2xl">Choisis une conversation</h2>
      <p className="max-w-xs text-muted">Ouvre-en une dans la liste, ou commence une nouvelle discussion.</p>
    </div>
  )
}

export function ChatPage() {
  const id = Number(useParams().id)
  const { data: conversations, isPending } = useConversations()
  const conversation = conversations?.find((item) => item.id === id)

  if (isPending) return <p className="grid h-full place-items-center text-muted">Chargement…</p>
  if (!conversation) {
    return (
      <div className="grid h-full place-content-center justify-items-center gap-3 p-8 text-center">
        <h2 className="text-2xl">Conversation introuvable</h2>
        <p className="text-muted">Elle n'existe plus, ou tu n'en fais plus partie.</p>
        <Link to="/" className="font-semibold text-leaf underline underline-offset-4">
          Revenir aux conversations
        </Link>
      </div>
    )
  }
  // La clé remet à zéro le brouillon, le défilement et les panneaux d'une conversation à l'autre.
  return <Chat key={conversation.id} conversation={conversation} />
}

function Chat({ conversation }: { conversation: Conversation }) {
  const me = useMe()
  const composer = useRef<ComposerHandle>(null)
  const [mode, setMode] = useState<ComposerMode>(null)
  const [toDelete, setToDelete] = useState<Message | null>(null)
  const [showDetails, setShowDetails] = useState(false)
  const [dragging, setDragging] = useState(false)
  const signalTyping = useTyping(conversation.id, me.id)
  const isAdmin = conversation.members.some((member) => member.id === me.id && member.role === 'admin')

  // Le message cité ou en cours de modification vient d'être supprimé.
  const onDeleted = useCallback((id: number) => setMode((current) => (current?.message.id === id ? null : current)), [])

  const remove = async (message: Message) => {
    try {
      updateMessage(await api.delete<Message>(`/messages/${message.id}`))
      onDeleted(message.id)
    } catch (error) {
      notifyError(error)
    }
  }

  const react = async (message: Message, emoji: string) => {
    try {
      updateMessage(await api.post<Message>(`/messages/${message.id}/reactions`, { emoji }))
    } catch (error) {
      notifyError(error)
    }
  }

  const onDrag = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setDragging(event.type !== 'dragleave' || event.currentTarget.contains(event.relatedTarget as Node))
  }

  return (
    <div className="flex h-full">
      <section
        aria-label={conversationTitle(conversation, me.id)}
        className="relative flex min-w-0 flex-1 flex-col"
        onDragEnter={onDrag}
        onDragOver={onDrag}
        onDragLeave={onDrag}
        onDrop={(event) => {
          event.preventDefault()
          setDragging(false)
          composer.current?.addFiles([...event.dataTransfer.files])
        }}
      >
        <Header conversation={conversation} meId={me.id} detailsOpen={showDetails} onToggleDetails={() => setShowDetails((open) => !open)} />
        <MessageList
          conversation={conversation}
          meId={me.id}
          isAdmin={isAdmin}
          onReply={(message) => setMode({ type: 'reply', message })}
          onEdit={(message) => setMode({ type: 'edit', message })}
          onDelete={setToDelete}
          onReact={react}
        />
        <Composer ref={composer} conversationId={conversation.id} meId={me.id} mode={mode} onModeChange={setMode} onTyping={signalTyping} />
        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-leaf bg-surface/95">
            <p className="font-display text-2xl font-semibold">Dépose tes fichiers ici</p>
          </div>
        )}
      </section>

      {showDetails && <DetailsPanel conversation={conversation} isAdmin={isAdmin} onClose={() => setShowDetails(false)} />}

      {toDelete && (
        <Confirm
          title="Supprimer ce message ?"
          text="Il disparaîtra pour tout le monde, avec ses fichiers. Cette action est définitive."
          action="Supprimer"
          onConfirm={() => remove(toDelete)}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  )
}

type HeaderProps = { conversation: Conversation; meId: number; detailsOpen: boolean; onToggleDetails: () => void }

function Header({ conversation, meId, detailsOpen, onToggleDetails }: HeaderProps) {
  const other = otherMember(conversation, meId)
  const online = usePresence((state) => state.online)
  const lastSeen = usePresence((state) => (other ? state.lastSeen[other.id] : undefined))
  const onlineCount = conversation.members.filter((member) => online.has(member.id)).length

  // Rafraîchit « Vu à… » quand le jour change ou que l'onglet reste longtemps ouvert.
  const [, tick] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => tick((value) => value + 1), 60_000)
    return () => clearInterval(timer)
  }, [])

  let status: string
  if (other) status = online.has(other.id) ? 'En ligne' : formatLastSeen(lastSeen ?? other.last_seen_at)
  else status = `${conversation.members.length} membre${conversation.members.length > 1 ? 's' : ''}, ${onlineCount} en ligne`

  return (
    <header className="flex items-center gap-3 border-b border-line bg-surface px-3 py-2.5 md:px-5">
      <Link to="/" aria-label="Revenir aux conversations" className="grid size-10 place-items-center rounded-lg hover:bg-sunken md:hidden">
        <ArrowLeft size={21} />
      </Link>
      {other ? <Avatar user={other} size={42} /> : <GroupAvatar members={conversation.members.filter((member) => member.id !== meId)} size={42} />}
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg leading-tight">{conversationTitle(conversation, meId)}</h2>
        <p className={`truncate text-sm ${other && online.has(other.id) ? 'font-medium text-leaf' : 'text-muted'}`}>{status}</p>
      </div>
      <IconButton
        label={detailsOpen ? 'Fermer les informations' : 'Informations'}
        aria-expanded={detailsOpen}
        onClick={onToggleDetails}
        className="text-muted hover:bg-sunken"
      >
        <Info size={21} />
      </IconButton>
    </header>
  )
}
