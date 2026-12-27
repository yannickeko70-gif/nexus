import { t } from '../i18n'
import { create } from 'zustand'

export type Theme = 'system' | 'light' | 'dark'
const THEME_KEY = 'nexus-theme'

function readTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

export type ToastKind = 'success' | 'error' | 'info'

type Ui = { theme: Theme; dialog: 'new' | 'settings' | 'quick' | null; toast: { id: number; text: string; kind: ToastKind } | null }

export const useUi = create<Ui>(() => ({ theme: readTheme(), dialog: null, toast: null }))

const prefersDark = window.matchMedia('(prefers-color-scheme: dark)')

export const isDark = () => {
  const { theme } = useUi.getState()
  return theme === 'dark' || (theme === 'system' && prefersDark.matches)
}

export function applyTheme() {
  const dark = isDark()
  // La barre du téléphone prend la couleur du cadre.
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0a0c1e' : '#10143a')
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}
prefersDark.addEventListener('change', applyTheme)

export function setTheme(theme: Theme) {
  useUi.setState({ theme })
  try {
    localStorage.setItem(THEME_KEY, theme)
  } catch {
    // Stockage bloqué : le choix vaut pour cette visite seulement.
  }
  applyTheme()
}

export const openDialog = (dialog: Ui['dialog']) => useUi.setState({ dialog })

let toastTimer: ReturnType<typeof setTimeout>

export function notify(text: string, kind: ToastKind = 'info') {
  clearTimeout(toastTimer)
  useUi.setState({ toast: { id: Date.now(), text, kind } })
  toastTimer = setTimeout(() => useUi.setState({ toast: null }), 5000)
}

export const notifyError = (error: unknown) => notify(error instanceof Error ? error.message : t('Une erreur est survenue.'), 'error')
