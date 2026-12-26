import { Search, Settings, SquarePen } from 'lucide-react'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Avatar, Button, GroupAvatar, IconButton, Logo } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { conversationTitle, firstName, formatListDate, messagePreview, otherMember } from '../../lib/format'
import type { Conversation } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { NewConversationDialog } from '../people/NewConversationDialog'
import { SettingsDialog } from '../settings/SettingsDialog'

const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

export function Sidebar() {
  const me = useMe()
  const connected = usePresence((state) => state.connected)
  const { data: conversations, isPending, isError, refetch } = useConversations()
  const [filter, setFilter] = useState('')
  const [dialog, setDialog] = useState<'new' | 'settings' | null>(null)

  const visible = conversations?.filter((conversation) =>
    normalize(conversationTitle(conversation, me.id)).includes(normalize(filter.trim())),
  )

  return (
    <div className="flex h-full flex-col bg-canopy text-canopy-ink">
      <header className="flex items-center gap-3 px-4 pt-4 pb-3">
        <Logo />
        <h1 className="flex-1 text-2xl">Palabre</h1>
        <IconButton label="Nouvelle conversation" onClick={() => setDialog('new')} className="hover:bg-canopy-raised">
          <SquarePen size={21} />
        </IconButton>
      </header>

      <div className="px-4 pb-3">
        <label className="flex items-center gap-2 rounded-lg bg-canopy-raised px-3 focus-within:ring-2 focus-within:ring-mango">
          <Search size={17} className="shrink-0 text-canopy-muted" aria-hidden="true" />
          <span className="sr-only">Filtrer les conversations</span>
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="Filtrer les conversations"
            className="w-full bg-transparent py-2.5 text-base outline-none placeholder:text-canopy-muted sm:text-[15px]"
          />
        </label>
      </div>

      {!connected && (
        <p role="status" className="mx-4 mb-3 rounded-lg bg-mango px-3 py-2 text-sm font-medium text-mango-ink">
          Connexion au direct perdue. Reconnexion en cours…
        </p>
      )}

      <nav aria-label="Conversations" className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        {isPending && <p className="px-3 py-6 text-canopy-muted">Chargement des conversations…</p>}
        {isError && (
          <div className="space-y-3 px-3 py-6">
            <p>Les conversations n'ont pas pu être chargées.</p>
            <Button variant="quiet" onClick={() => refetch()}>
              Réessayer
            </Button>
          </div>
        )}
        {conversations?.length === 0 && (
          <div className="space-y-4 px-3 py-6">
            <p className="text-canopy-muted">Tu n'as pas encore de conversation. Cherche une personne pour lui écrire.</p>
            <button
              type="button"
              onClick={() => setDialog('new')}
              className="min-h-11 rounded-lg bg-mango px-4 font-semibold text-mango-ink hover:brightness-105"
            >
              Nouvelle conversation
            </button>
          </div>
        )}
        {conversations && conversations.length > 0 && visible?.length === 0 && (
          <p className="px-3 py-6 text-canopy-muted">Aucune conversation ne correspond à « {filter} ».</p>
        )}
        <ul className="space-y-0.5">
          {visible?.map((conversation) => (
            <li key={conversation.id}>
              <Row conversation={conversation} meId={me.id} />
            </li>
          ))}
        </ul>
      </nav>

      <button
        type="button"
        onClick={() => setDialog('settings')}
        className="flex items-center gap-3 border-t border-canopy-raised px-4 py-3 text-left hover:bg-canopy-raised"
      >
        <Avatar user={me} size={38} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{me.name}</span>
          <span className="block truncate text-sm text-canopy-muted">@{me.username}</span>
        </span>
        <Settings size={19} className="text-canopy-muted" aria-hidden="true" />
        <span className="sr-only">Ouvrir les réglages</span>
      </button>

      {dialog === 'new' && <NewConversationDialog onClose={() => setDialog(null)} />}
      {dialog === 'settings' && <SettingsDialog onClose={() => setDialog(null)} />}
    </div>
  )
}

function Row({ conversation, meId }: { conversation: Conversation; meId: number }) {
  const other = otherMember(conversation, meId)
  const last = conversation.last_message
  const unread = conversation.unread_count

  let author = ''
  if (last && last.type === 'text' && !last.deleted) {
    if (last.user.id === meId) author = 'Toi : '
    else if (conversation.type === 'group') author = `${firstName(last.user)} : `
  }

  return (
    <NavLink
      to={`/c/${conversation.id}`}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 ${isActive ? 'bg-canopy-raised' : 'hover:bg-canopy-raised/50'}`
      }
    >
      {other ? (
        <Avatar user={other} size={46} showStatus />
      ) : (
        <GroupAvatar members={conversation.members.filter((member) => member.id !== meId)} size={46} />
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{conversationTitle(conversation, meId)}</span>
          {last && (
            <span className={`shrink-0 text-xs ${unread ? 'font-semibold text-mango' : 'text-canopy-muted'}`}>
              {formatListDate(last.created_at)}
            </span>
          )}
        </span>
        <span className="flex items-center justify-between gap-2">
          <span className={`truncate text-sm ${unread ? 'text-canopy-ink' : 'text-canopy-muted'}`}>
            {last ? author + messagePreview(last) : 'Écris le premier message'}
          </span>
          {unread > 0 && (
            <span className="shrink-0 rounded-full bg-mango px-1.5 text-center text-xs leading-5 font-bold text-mango-ink" style={{ minWidth: 20 }}>
              {unread > 99 ? '99+' : unread}
              <span className="sr-only"> non lus</span>
            </span>
          )}
        </span>
      </span>
    </NavLink>
  )
}
