import { faBellSlash, faGear, faMagnifyingGlass, faPenToSquare, faThumbtack } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Avatar, Button, GroupAvatar, IconButton, Logo, Ticks } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { logout } from '../../hooks/useAuth'
import { conversationTitle, deliveryOf, firstName, formatListDate, messagePreview, otherMember } from '../../lib/format'
import type { Conversation } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notifyError, openDialog } from '../../stores/ui'
import { MessageResults } from './MessageResults'
import { NotificationBanner } from './NotificationBanner'

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

const TABS = [
  { value: 'all', label: 'Toutes', test: () => true, empty: '' },
  { value: 'unread', label: 'Non lues', test: (item: Conversation) => item.unread_count > 0, empty: 'Tu as tout lu.' },
  { value: 'groups', label: 'Groupes', test: (item: Conversation) => item.type === 'group', empty: "Tu n'as pas encore de groupe." },
]

export function Sidebar() {
  const me = useMe()
  const connected = usePresence((state) => state.connected)
  const { data: conversations, isPending, isError, refetch } = useConversations()
  const [text, setText] = useState('')
  const [tabValue, setTab] = useState('all')
  const tab = TABS.find((item) => item.value === tabValue)!

  const query = normalize(text.trim())
  const visible = conversations?.filter((item) => (query ? normalize(conversationTitle(item, me.id)).includes(query) : tab.test(item)))

  return (
    <div className="flex h-full flex-col border-r border-line bg-surface">
      <header className="flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <span className="md:hidden">
          <Logo size={34} />
        </span>
        <h1 className="flex-1 pl-1 text-2xl">
          <span className="md:hidden">Nexus</span>
          <span className="hidden md:inline">Discussions</span>
        </h1>
        <span className="flex md:hidden">
          <IconButton label="Nouvelle conversation" onClick={() => openDialog('new')} className="text-accent">
            <Icon icon={faPenToSquare} size={20} />
          </IconButton>
          <IconButton label="Réglages" onClick={() => openDialog('settings')} className="text-muted">
            <Icon icon={faGear} size={20} />
          </IconButton>
        </span>
      </header>

      <div className="px-4 pb-3">
        <label className="flex items-center gap-2.5 rounded-xl bg-sunken px-3.5 focus-within:ring-2 focus-within:ring-accent">
          <Icon icon={faMagnifyingGlass} size={15} className="text-muted" />
          <span className="sr-only">Rechercher une conversation ou un message</span>
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Rechercher"
            className="w-full bg-transparent py-2.5 text-base outline-none placeholder:text-muted sm:text-[15px]"
          />
        </label>
        {!query && (
          <div className="mt-3 flex gap-1.5" role="group" aria-label="Filtrer les conversations">
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item === tab}
                onClick={() => setTab(item.value)}
                className={`min-h-8 rounded-full px-3 text-sm font-semibold ${item === tab ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-sunken'}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!connected && (
        <p role="status" className="mx-4 mb-3 rounded-xl bg-coral px-3.5 py-2 text-sm font-medium text-coral-ink">
          Connexion au direct perdue. Reconnexion en cours…
        </p>
      )}
      {me.is_guest ? <DemoBanner /> : me.push_key && <NotificationBanner publicKey={me.push_key} />}

      <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {isPending && <p className="px-3 py-6 text-muted">Chargement des conversations…</p>}
        {isError && (
          <div className="space-y-3 px-3 py-6">
            <p>Les conversations n'ont pas pu être chargées.</p>
            <Button variant="quiet" onClick={() => refetch()}>
              Réessayer
            </Button>
          </div>
        )}
        {conversations?.length === 0 && !query && (
          <div className="space-y-4 px-3 py-6">
            <p className="text-muted">Tu n'as pas encore de conversation. Cherche une personne pour lui écrire.</p>
            <Button onClick={() => openDialog('new')}>Nouvelle conversation</Button>
          </div>
        )}
        {conversations && conversations.length > 0 && !query && visible?.length === 0 && <p className="px-3 py-6 text-muted">{tab.empty}</p>}

        {query && visible && visible.length > 0 && <h2 className="px-3 pt-1 pb-1 text-sm font-semibold text-muted">Conversations</h2>}
        <ul className="space-y-0.5">
          {visible?.map((conversation) => (
            <li key={conversation.id}>
              <Row conversation={conversation} meId={me.id} />
            </li>
          ))}
        </ul>
        {query.length >= 2 && conversations && (
          <>
            <h2 className="px-3 pt-4 pb-1 text-sm font-semibold text-muted">Messages</h2>
            <MessageResults text={text} meId={me.id} conversations={conversations} />
          </>
        )}
      </nav>
    </div>
  )
}

function DemoBanner() {
  return (
    <div className="mx-4 mb-3 rounded-2xl bg-accent/10 px-3.5 py-3 text-sm">
      <p>
        <strong className="font-semibold">Tu es dans la démo.</strong> Les contacts sont fictifs et te répondent automatiquement.
      </p>
      <button type="button" onClick={() => logout().catch(notifyError)} className="mt-1 py-1 font-bold text-accent hover:underline">
        Quitter la démo
      </button>
    </div>
  )
}

function Row({ conversation, meId }: { conversation: Conversation; meId: number }) {
  const other = otherMember(conversation, meId)
  const last = conversation.last_message
  const unread = conversation.unread_count
  const loud = unread > 0 && !conversation.muted
  const mine = last?.type === 'text' && !last.deleted && last.user.id === meId
  const author = last?.type === 'text' && !last.deleted && !mine && conversation.type === 'group' ? `${firstName(last.user)} : ` : ''

  return (
    <NavLink
      to={`/c/${conversation.id}`}
      className={({ isActive }) => `flex items-center gap-3 rounded-2xl px-3 py-2.5 ${isActive ? 'bg-accent/12' : 'hover:bg-sunken'}`}
    >
      {other ? (
        <Avatar user={other} size={48} showStatus />
      ) : (
        <GroupAvatar members={conversation.members.filter((member) => member.id !== meId)} size={48} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{conversationTitle(conversation, meId)}</span>
          {last && <span className={`shrink-0 text-xs ${loud ? 'font-semibold text-accent' : 'text-muted'}`}>{formatListDate(last.created_at)}</span>}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={`flex min-w-0 flex-1 items-center gap-1 text-sm ${loud ? 'font-medium text-ink' : 'text-muted'}`}>
            {mine && last && <Ticks status={deliveryOf(last, conversation, meId)} size={12} />}
            <span className="truncate">{last ? author + messagePreview(last) : 'Écris le premier message'}</span>
          </span>
          {conversation.muted && <Icon icon={faBellSlash} size={12} label="En sourdine" className="text-muted" />}
          {conversation.pinned && <Icon icon={faThumbtack} size={12} label="Épinglée" className="text-muted" />}
          {unread > 0 && (
            <span
              className={`min-w-5 shrink-0 rounded-full px-1.5 text-center text-xs leading-5 font-bold ${loud ? 'bg-coral text-coral-ink' : 'bg-sunken text-muted'}`}
            >
              {unread > 99 ? '99+' : unread}
              <span className="sr-only"> non lus</span>
            </span>
          )}
        </span>
      </span>
    </NavLink>
  )
}
