import { useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes, useMatch } from 'react-router-dom'
import { Button, Logo } from './components/ui'
import { AuthPage } from './features/auth/AuthPage'
import { ChatPage, EmptyChat } from './features/chat/ChatPage'
import { Sidebar } from './features/sidebar/Sidebar'
import { useAccount, useMe } from './hooks/useAuth'
import { useConversations } from './hooks/useChat'
import { useRealtime } from './hooks/useRealtime'
import { useUi } from './stores/ui'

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
      <div className="grid h-full place-items-center" role="status" aria-label="Chargement">
        <Logo size={56} />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="grid h-full place-content-center justify-items-center gap-4 p-6 text-center">
        <Logo size={56} />
        <h1 className="text-2xl">Le serveur est injoignable</h1>
        <p className="max-w-sm text-muted">Vérifie ta connexion et que l'API est bien lancée, puis réessaie.</p>
        <Button onClick={() => refetch()}>Réessayer</Button>
      </div>
    )
  }

  return me ? (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<EmptyChat />} />
        <Route path="/c/:id" element={<ChatPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  ) : (
    <Routes>
      <Route path="/connexion" element={<AuthPage key="login" mode="login" />} />
      <Route path="/inscription" element={<AuthPage key="register" mode="register" />} />
      <Route path="*" element={<Navigate to="/connexion" replace />} />
    </Routes>
  )
}

/** Sur mobile, un seul volet à la fois : la liste, ou la conversation. */
function Shell() {
  const me = useMe()
  useRealtime(me.id)
  const inConversation = useMatch('/c/:id') !== null
  const { data: conversations = [] } = useConversations()
  const unread = conversations.reduce((total, conversation) => total + conversation.unread_count, 0)

  useEffect(() => {
    document.title = unread > 0 ? `(${unread}) Palabre` : 'Palabre'
    return () => {
      document.title = 'Palabre'
    }
  }, [unread])

  return (
    <div className="flex h-dvh overflow-hidden">
      <div className={`w-full md:block md:w-[22rem] md:shrink-0 ${inConversation ? 'hidden' : ''}`}>
        <Sidebar />
      </div>
      <main className={`min-w-0 flex-1 md:block ${inConversation ? '' : 'hidden'}`}>
        <Outlet />
      </main>
    </div>
  )
}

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
      className="pointer-events-none fixed inset-auto top-4 left-1/2 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-lg bg-ink px-4 py-3 text-ground shadow-lg"
    >
      {toast?.text}
    </div>
  )
}
