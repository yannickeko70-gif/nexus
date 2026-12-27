import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { leave } from './hooks/useAuth'
import './index.css'
import './lib/install'
import { setUnauthorizedHandler } from './lib/api'
import { keys, queryClient } from './lib/cache'
import { applyTheme } from './stores/ui'

applyTheme()

navigator.serviceWorker?.register('/sw.js').catch(() => {
  // Navigation privée ou adresse sans HTTPS : Nexus marche, sans notifications.
})

// Session expirée pendant l'utilisation : retour à l'écran de connexion.
setUnauthorizedHandler(() => {
  if (queryClient.getQueryData(keys.me)) leave()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
)
