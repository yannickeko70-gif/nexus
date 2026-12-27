import { t } from '../../i18n'
import {
  faAt,
  faBellSlash,
  faCheckDouble,
  faComments,
  faEnvelope,
  faGear,
  faInbox,
  faMagnifyingGlass,
  faPenToSquare,
  faStar,
  faThumbtack,
  faUserGroup,
  faWifi,
} from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Button, ConversationAvatar, EmptyState, IconButton, Logo, Ticks } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { logout } from '../../hooks/useAuth'
import { conversationTitle, deliveryOf, firstName, formatListDate, messagePreview, matches } from '../../lib/format'
import type { Conversation } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notifyError, openDialog } from '../../stores/ui'
import { MessageResults } from './MessageResults'
import { StarredMessages } from './StarredMessages'
import { NotificationBanner } from './NotificationBanner'

const TABS = [
  { value: 'all', label: t('Toutes'), icon: faInbox, test: () => true, empty: '' },
  { value: 'unread', label: t('Non lues'), icon: faEnvelope, test: (item: Conversation) => item.unread_count > 0, empty: t('Tu es à jour, bravo !') },
  {
    value: 'groups',
    label: t('Groupes'),
    icon: faUserGroup,
    test: (item: Conversation) => item.type === 'group',
    empty: t("Tu n'as pas encore de groupe"),
  },
  { value: 'starred', label: t('Importants'), icon: faStar, test: () => false, empty: '' },
]

export function Sidebar() {
  const me = useMe()
  const connected = usePresence((state) => state.connected)
  const { data: conversations, isPending, isError, refetch } = useConversations()
  const [text, setText] = useState('')
  const [tabValue, setTab] = useState('all')
  const tab = TABS.find((item) => item.value === tabValue)!

  const query = text.trim()
  const showStars = tab.value === 'starred' && !query
  const visible = conversations?.filter((item) => (query ? matches(conversationTitle(item, me.id), query) : tab.test(item)))

  return (
    <div className="flex h-full flex-col border-r border-line bg-surface">
      <header className="flex items-center gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <span className="md:hidden">
          <Logo size={34} />
        </span>
        <h1 className="flex-1 pl-1 text-2xl">
          <span className="md:hidden">Nexus</span>
          <span className="hidden md:inline">{t('Discussions')}</span>
        </h1>
        <span className="flex md:hidden">
          <IconButton label={t('Nouvelle conversation')} onClick={() => openDialog('new')} className="text-accent">
            <Icon icon={faPenToSquare} size={20} />
          </IconButton>
          <IconButton label={t('Réglages')} onClick={() => openDialog('settings')} className="text-muted">
            <Icon icon={faGear} size={20} />
          </IconButton>
        </span>
      </header>

      <div className="px-4 pb-3">
        <label className="flex items-center gap-2.5 rounded-xl bg-sunken px-3.5 focus-within:ring-2 focus-within:ring-accent">
          <Icon icon={faMagnifyingGlass} size={15} className="text-muted" />
          <span className="sr-only">{t('Rechercher une conversation ou un message')}</span>
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('Rechercher')}
            className="w-full bg-transparent py-2.5 text-base outline-none placeholder:text-muted sm:text-[15px]"
          />
        </label>
        {!query && (
          <div className="-mx-4 mt-3 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none]" role="group" aria-label={t('Filtrer les conversations')}>
            {TABS.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={item === tab}
                onClick={() => setTab(item.value)}
                className={`flex min-h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-sm font-semibold ${item === tab ? 'bg-accent/12 text-accent' : 'text-muted hover:bg-sunken'}`}
              >
                {item.value === 'starred' ? (
                  <Icon icon={item.icon} size={15} label={item.label} />
                ) : (
                  <>
                    <Icon icon={item.icon} size={12} /> {item.label}
                  </>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {!connected && (
        <p role="status" className="mx-4 mb-3 flex items-center gap-2.5 rounded-xl bg-coral px-3.5 py-2 text-sm font-medium text-coral-ink">
          <Icon icon={faWifi} size={14} /> {t('Connexion perdue. On te reconnecte…')}
        </p>
      )}
      {me.is_guest ? <DemoBanner /> : me.push_key && <NotificationBanner publicKey={me.push_key} />}

      <nav aria-label={t('Conversations')} className="min-h-0 flex-1 overflow-y-auto px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        {isPending && <p className="px-3 py-6 text-muted">{t('Chargement des conversations…')}</p>}
        {isError && (
          <div className="space-y-3 px-3 py-6">
            <p>{t("Les conversations n'ont pas pu être chargées.")}</p>
            <Button variant="quiet" onClick={() => refetch()}>
              {t('Réessayer')}
            </Button>
          </div>
        )}
        {conversations?.length === 0 && !query && (
          <EmptyState icon={faComments} title={t("C'est calme par ici")}>
            <p className="mb-4">{t("Cherche quelqu'un par son nom ou son pseudo pour lui écrire.")}</p>
            <Button onClick={() => openDialog('new')}>
              <Icon icon={faPenToSquare} size={16} /> {t('Nouvelle conversation')}
            </Button>
          </EmptyState>
        )}
        {conversations && conversations.length > 0 && !query && !showStars && visible?.length === 0 && (
          <EmptyState icon={tab.value === 'unread' ? faCheckDouble : tab.icon} title={tab.empty} />
        )}
        {conversations && showStars && (
          <>
            <h2 className="px-3 pt-1 pb-1 text-sm font-semibold text-muted">{t('Messages importants')}</h2>
            <StarredMessages conversations={conversations} meId={me.id} />
          </>
        )}

        {query && visible && visible.length > 0 && <h2 className="px-3 pt-1 pb-1 text-sm font-semibold text-muted">{t('Conversations')}</h2>}
        <ul className="space-y-0.5">
          {visible?.map((conversation) => (
            <li key={conversation.id}>
              <Row conversation={conversation} meId={me.id} />
            </li>
          ))}
        </ul>
        {query.length >= 2 && conversations && (
          <>
            <h2 className="px-3 pt-4 pb-1 text-sm font-semibold text-muted">{t('Messages')}</h2>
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
        <strong className="font-semibold">{t('Tu es dans la démo.')}</strong> {t('Les contacts sont fictifs et te répondent automatiquement.')}
      </p>
      <button type="button" onClick={() => logout().catch(notifyError)} className="mt-1 py-1 font-bold text-accent hover:underline">
        {t('Quitter la démo')}
      </button>
    </div>
  )
}

function Row({ conversation, meId }: { conversation: Conversation; meId: number }) {
  const last = conversation.last_message
  const unread = conversation.unread_count
  const loud = unread > 0 && (!conversation.muted || conversation.mentioned)
  const mine = last?.type === 'text' && !last.deleted && last.user.id === meId
  const author = last?.type === 'text' && !last.deleted && !mine && conversation.type === 'group' ? `${t('{0} :', firstName(last.user))} ` : ''

  return (
    <NavLink
      to={`/c/${conversation.id}`}
      className={({ isActive }) => `flex items-center gap-3 rounded-2xl px-3 py-2.5 ${isActive ? 'bg-accent/12' : 'hover:bg-sunken'}`}
    >
      <ConversationAvatar conversation={conversation} meId={meId} size={48} showStatus />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-semibold">{conversationTitle(conversation, meId)}</span>
          {last && <span className={`shrink-0 text-xs ${loud ? 'font-semibold text-accent' : 'text-muted'}`}>{formatListDate(last.created_at)}</span>}
        </span>
        <span className="mt-0.5 flex items-center gap-2">
          <span className={`flex min-w-0 flex-1 items-center gap-1 text-sm ${loud ? 'font-medium text-ink' : 'text-muted'}`}>
            {mine && last && <Ticks status={deliveryOf(last, conversation, meId)} size={12} />}
            <span className="truncate">{last ? author + messagePreview(last) : t('Écris le premier message')}</span>
          </span>
          {conversation.muted && <Icon icon={faBellSlash} size={12} label={t('En sourdine')} className="text-muted" />}
          {conversation.pinned && <Icon icon={faThumbtack} size={12} label={t('Épinglée')} className="text-muted" />}
          {conversation.mentioned && (
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand text-white">
              <Icon icon={faAt} size={11} label={t('On te mentionne')} />
            </span>
          )}
          {unread > 0 && (
            <span
              className={`min-w-5 shrink-0 rounded-full px-1.5 text-center text-xs leading-5 font-bold ${loud ? 'bg-coral text-coral-ink' : 'bg-sunken text-muted'}`}
            >
              {unread > 99 ? '99+' : unread}
              <span className="sr-only"> {t('non lus')}</span>
            </span>
          )}
        </span>
      </span>
    </NavLink>
  )
}
