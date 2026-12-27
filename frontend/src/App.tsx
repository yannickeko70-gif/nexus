import { t } from './i18n'
import { faCircleCheck, faCircleExclamation, faCircleInfo } from '@fortawesome/free-solid-svg-icons'
import { Icon } from './components/Icon'
import { useEffect, useRef, useState } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useMatch, useNavigate } from 'react-router-dom'
import { Button, Logo } from './components/ui'
import { AuthPage } from './features/auth/AuthPage'
import { ForgotPasswordPage } from './features/auth/ForgotPasswordPage'
import { ChatPage, EmptyChat } from './features/chat/ChatPage'
import { GroupInvitePage, PersonInvitePage } from './features/invites/InvitePage'
import { SettingsDialog } from './features/settings/SettingsDialog'
import { NewConversationDialog } from './features/people/NewConversationDialog'
import { QuickSwitch } from './features/sidebar/QuickSwitch'
import { Sidebar } from './features/sidebar/Sidebar'
import { useAccount, useMe } from './hooks/useAuth'
import { useConversations } from './hooks/useChat'
import { useExpiry } from './hooks/useExpiry'
import { useRealtime } from './hooks/useRealtime'
import { forgetInvite, pendingInvite } from './lib/invites'
import { refreshPush } from './lib/push'
import { openDialog, useUi } from './stores/ui'

export default function App() {
  return (
    <BrowserRouter>
      <Session />
      <Toast />
    </BrowserRouter>
  )
}

function Session() {
  const { data: me, isPending, isError, refetch } = useAccount()

  if (isPending) {
    return (
      <div className="chrome grid h-full place-items-center" role="status" aria-label={t('Chargement')}>
        <Logo size={56} />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="chrome grid h-full place-content-center justify-items-center gap-4 p-6 text-center">
        <Logo size={56} />
        <h1 className="text-2xl">{t('Petit souci de connexion')}</h1>
        <p className="max-w-sm text-muted">{t("On n'arrive pas à joindre Nexus. Vérifie ta connexion, puis réessaie.")}</p>
        <Button onClick={() => refetch()}>{t('Réessayer')}</Button>
      </div>
    )
  }

  return me ? (
    <Routes>
      <Route path="/i/:token" element={<GroupInvitePage />} />
      <Route path="/u/:username" element={<PersonInvitePage />} />
      <Route element={<Shell />}>
        <Route index element={<EmptyChat />} />
        <Route path="/c/:id" element={<ChatPage />} />
      </Route>
      <Route path="*" element={<Landing />} />
    </Routes>
  ) : (
    <Routes>
      <Route path="/i/:token" element={<GroupInvitePage />} />
      <Route path="/u/:username" element={<PersonInvitePage />} />
      <Route path="/connexion" element={<AuthPage key="login" mode="login" />} />
      <Route path="/mot-de-passe-oublie" element={<ForgotPasswordPage />} />
      <Route path="/inscription" element={<AuthPage key="register" mode="register" />} />
      <Route path="*" element={<Navigate to="/connexion" replace />} />
    </Routes>
  )
}

/** Après la connexion : l'invitation ouverte juste avant, sinon l'accueil. */
function Landing() {
  const [path] = useState(pendingInvite)
  useEffect(forgetInvite, [])
  return <Navigate to={path ?? '/'} replace />
}

/** Sur mobile, un seul volet à la fois : la liste, ou la conversation. */
function Shell() {
  const me = useMe()
  useRealtime(me.id, !me.hide_last_seen)
  useExpiry()
  const inConversation = useMatch('/c/:id') !== null
  const { data: conversations = [] } = useConversations()
  // Les conversations en sourdine gardent leur compteur, mais ne réclament pas l'attention.
  const unread = conversations.reduce((total, conversation) => total + (conversation.muted ? 0 : conversation.unread_count), 0)
  const dialog = useUi((state) => state.dialog)
  const navigate = useNavigate()

  // Nombre de messages non lus : dans l'onglet, et sur l'icône de l'appli installée.
  useEffect(() => {
    const showBadge = (count: number) => {
      const badge = navigator as { setAppBadge?: (count: number) => Promise<void> }
      badge.setAppBadge?.(count).catch(() => {})
    }
    document.title = unread > 0 ? `(${unread}) Nexus` : 'Nexus'
    showBadge(unread)
    return () => {
      document.title = 'Nexus'
      showBadge(0)
    }
  }, [unread])

  useEffect(() => {
    if (me.push_key) refreshPush(me.push_key).catch(() => {})
  }, [me.push_key])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      event.preventDefault()
      // Pas par-dessus une fenêtre déjà ouverte.
      if (!document.querySelector('dialog[open]')) openDialog('quick')
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // Clic sur une notification alors que Nexus est déjà ouvert.
  useEffect(() => {
    const worker = navigator.serviceWorker as ServiceWorkerContainer | undefined
    const onMessage = (event: MessageEvent) => event.data?.type === 'open' && navigate(event.data.path)
    worker?.addEventListener('message', onMessage)
    return () => worker?.removeEventListener('message', onMessage)
  }, [navigate])

  return (
    <div className="flex h-dvh overflow-hidden">
      <div className={`w-full md:block md:w-[19rem] md:shrink-0 lg:w-[21rem] ${inConversation ? 'hidden' : ''}`}>
        <Sidebar />
      </div>
      <main className={`min-w-0 flex-1 overflow-hidden md:my-2.5 md:mr-2.5 md:block md:rounded-2xl md:bg-surface ${inConversation ? '' : 'hidden'}`}>
        <Outlet />
      </main>
      {dialog === 'new' && <NewConversationDialog onClose={() => openDialog(null)} />}
      {dialog === 'quick' && <QuickSwitch onClose={() => openDialog(null)} />}
      {dialog === 'settings' && <SettingsDialog onClose={() => openDialog(null)} />}
    </div>
  )
}

const TOAST_ICONS = { success: faCircleCheck, error: faCircleExclamation, info: faCircleInfo }

function Toast() {
  const toast = useUi((state) => state.toast)
  const ref = useRef<HTMLDivElement>(null)

  // Un « popover » rouvert passe devant tout, y compris une boîte de dialogue.
  useEffect(() => {
    const element = ref.current
    if (!element?.showPopover) return
    if (element.matches(':popover-open')) element.hidePopover()
    if (toast) element.showPopover()
  }, [toast])

  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className="rise pointer-events-none fixed inset-auto top-4 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-[10px] bg-ink px-4 py-2.5 text-[15px] text-surface shadow-lg"
    >
      {toast && (
        <span className="flex items-center gap-2.5">
          <Icon icon={TOAST_ICONS[toast.kind]} size={17} />
          {toast.text}
        </span>
      )}
    </div>
  )
}
