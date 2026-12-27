import { t, plural } from '../../i18n'
import { faArrowLeft, faBellSlash, faCircleInfo, faFileArrowUp, faHourglassHalf, faMagnifyingGlass } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Confirm, ConversationAvatar, IconButton, Logo } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { useTyping } from '../../hooks/useRealtime'
import { api } from '../../lib/api'
import { putConversation, updateMessage } from '../../lib/cache'
import { conversationTitle, formatLastSeen, otherMember } from '../../lib/format'
import { ttlLabel } from '../../lib/themes'
import type { Conversation, Message } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notifyError } from '../../stores/ui'
import { Composer, type ComposerHandle, type ComposerMode } from './Composer'
import { DetailsPanel } from './DetailsPanel'
import { ForwardDialog } from './ForwardDialog'
import { MediaPanel } from './MediaPanel'
import { MessageList } from './MessageList'
import { PinnedBar } from './PinnedBar'
import { SearchPanel } from './SearchPanel'
import { WriteBlocked } from './WriteBlocked'

export function EmptyChat() {
  return (
    <div className="grid h-full place-content-center justify-items-center gap-4 p-8 text-center">
      <Logo size={72} />
      <h2 className="text-2xl">{t('À qui veux-tu parler ?')}</h2>
      <p className="max-w-xs text-muted">{t('Ouvre une conversation dans la liste, ou commences-en une nouvelle.')}</p>
    </div>
  )
}

export function ChatPage() {
  const id = Number(useParams().id)
  const { data: conversations, isPending } = useConversations()
  const conversation = conversations?.find((item) => item.id === id)

  if (isPending) return <p className="grid h-full place-items-center text-muted">{t('Chargement…')}</p>
  if (!conversation) {
    return (
      <div className="grid h-full place-content-center justify-items-center gap-3 p-8 text-center">
        <h2 className="text-2xl">{t('Conversation introuvable')}</h2>
        <p className="text-muted">{t("Elle n'existe plus, ou tu n'en fais plus partie.")}</p>
        <Link to="/" className="font-semibold text-accent underline underline-offset-4">
          {t('Revenir aux conversations')}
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
  const [panel, setPanel] = useState<'details' | 'search' | 'media' | null>(null)
  const [toForward, setToForward] = useState<Message | null>(null)
  const togglePanel = (name: 'details' | 'search') => setPanel((current) => (current === name ? null : name))
  const [params] = useSearchParams()
  const { key } = useLocation()
  const messageId = Number(params.get('message'))
  const jump = useMemo(() => (messageId ? { id: messageId, key } : null), [messageId, key])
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

  const pin = async (message: Message, pinned: boolean) => {
    try {
      putConversation(
        pinned
          ? await api.delete<Conversation>(`/conversations/${conversation.id}/pin`)
          : await api.post<Conversation>(`/messages/${message.id}/pin`),
      )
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
        data-chat-theme={conversation.theme}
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
        <Header conversation={conversation} meId={me.id} panel={panel} onToggle={togglePanel} />
        {conversation.pinned_message && (
          <PinnedBar
            message={conversation.pinned_message}
            canUnpin={conversation.write_block === null && (isAdmin || conversation.type === 'direct')}
            onUnpin={() => pin(conversation.pinned_message!, true)}
          />
        )}
        <MessageList
          conversation={conversation}
          me={me}
          jump={jump}
          isAdmin={isAdmin}
          onReply={(message) => setMode({ type: 'reply', message })}
          onEdit={(message) => setMode({ type: 'edit', message })}
          onDelete={setToDelete}
          onForward={setToForward}
          onReact={react}
          onPin={pin}
        />
        {conversation.write_block ? (
          <WriteBlocked conversation={conversation} meId={me.id} />
        ) : (
          <Composer ref={composer} conversation={conversation} me={me} mode={mode} onModeChange={setMode} onTyping={signalTyping} />
        )}
        {dragging && (
          <div className="pointer-events-none absolute inset-3 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-accent bg-surface/95">
            <p className="flex items-center gap-3 font-display text-2xl font-semibold">
              <Icon icon={faFileArrowUp} size={24} className="text-accent" /> {t('Dépose tes fichiers ici')}
            </p>
          </div>
        )}
      </section>

      {panel === 'details' && (
        <DetailsPanel conversation={conversation} isAdmin={isAdmin} onOpenMedia={() => setPanel('media')} onClose={() => setPanel(null)} />
      )}
      {panel === 'media' && <MediaPanel conversation={conversation} onBack={() => setPanel('details')} />}
      {panel === 'search' && <SearchPanel conversation={conversation} meId={me.id} onClose={() => setPanel(null)} />}

      {toForward && <ForwardDialog message={toForward} meId={me.id} onClose={() => setToForward(null)} />}
      {toDelete && (
        <Confirm
          title={t('Supprimer ce message ?')}
          text={t('Il disparaîtra pour tout le monde, avec ses fichiers. Cette action est définitive.')}
          action={t('Supprimer')}
          onConfirm={() => remove(toDelete)}
          onClose={() => setToDelete(null)}
        />
      )}
    </div>
  )
}

type HeaderProps = {
  conversation: Conversation
  meId: number
  panel: 'details' | 'search' | 'media' | null
  onToggle: (panel: 'details' | 'search') => void
}

function Header({ conversation, meId, panel, onToggle }: HeaderProps) {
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

  const membersCount = plural(conversation.members.length, '{0} membre', '{0} membres')
  let status: string
  if (other?.is_demo) status = t('Contact de démonstration')
  else if (other) status = online.has(other.id) ? t('En ligne') : formatLastSeen(other.last_seen_at && (lastSeen ?? other.last_seen_at))
  else status = onlineCount > 0 ? t('{0}, {1} en ligne', membersCount, onlineCount) : membersCount

  return (
    <header className="flex items-center gap-3 border-b border-line bg-surface px-3 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 md:px-5">
      <Link to="/" aria-label={t('Revenir aux conversations')} className="grid size-10 place-items-center rounded-lg hover:bg-sunken md:hidden">
        <Icon icon={faArrowLeft} size={21} />
      </Link>
      <button
        type="button"
        onClick={() => onToggle('details')}
        aria-label={t('Voir les informations')}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left"
      >
        <ConversationAvatar conversation={conversation} meId={meId} size={42} />
        <span className="min-w-0">
          <span className="flex items-center gap-2 text-lg leading-tight font-bold tracking-tight">
            <span className="truncate">{conversationTitle(conversation, meId)}</span>
            {conversation.message_ttl && (
              <Icon
                icon={faHourglassHalf}
                size={13}
                label={t('Messages éphémères : {0}', ttlLabel(conversation.message_ttl))}
                className="text-muted"
              />
            )}
            {conversation.muted && <Icon icon={faBellSlash} size={13} label={t('En sourdine')} className="text-muted" />}
          </span>
          <span className={`block truncate text-sm ${status === 'En ligne' ? 'font-medium text-accent' : 'text-muted'}`}>{status}</span>
        </span>
      </button>
      <IconButton
        label={t('Rechercher dans la conversation')}
        aria-expanded={panel === 'search'}
        onClick={() => onToggle('search')}
        className={panel === 'search' ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-sunken'}
      >
        <Icon icon={faMagnifyingGlass} size={18} />
      </IconButton>
      <IconButton
        label={t('Informations')}
        aria-expanded={panel === 'details'}
        onClick={() => onToggle('details')}
        className={panel === 'details' ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-sunken'}
      >
        <Icon icon={faCircleInfo} size={19} />
      </IconButton>
    </header>
  )
}
