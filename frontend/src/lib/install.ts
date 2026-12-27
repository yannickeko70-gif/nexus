import { create } from 'zustand'

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Proposition d'installation du navigateur (Android et ordinateur), gardée pour notre propre bouton. */
export const useInstall = create<{ prompt: InstallPrompt | null }>(() => ({ prompt: null }))

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  useInstall.setState({ prompt: event as InstallPrompt })
})
window.addEventListener('appinstalled', () => useInstall.setState({ prompt: null }))

export async function install() {
  const { prompt } = useInstall.getState()
  if (!prompt) return
  await prompt.prompt()
  await prompt.userChoice
  useInstall.setState({ prompt: null })
}
