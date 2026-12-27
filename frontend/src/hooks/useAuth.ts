import { useQuery } from '@tanstack/react-query'
import { api, ApiError } from '../lib/api'
import { keys, queryClient } from '../lib/cache'
import { configureEcho, disconnectEcho } from '../lib/echo'
import { disablePush } from '../lib/push'
import type { Account } from '../lib/types'

const remember = (account: Account) => {
  configureEcho(account.realtime)
  return account
}

/** Compte connecté : undefined pendant le chargement, null si personne n'est connecté. */
export const useAccount = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: () =>
      api
        .get<Account>('/user')
        .then(remember)
        .catch((error) => {
          if (error instanceof ApiError && error.status === 401) return null
          throw error
        }),
  })

/** À utiliser uniquement dans les écrans réservés aux personnes connectées. */
export function useMe(): Account {
  const { data } = useAccount()
  if (!data) throw new Error('Aucun compte connecté.')
  return data
}

export const setAccount = (account: Account) => queryClient.setQueryData(keys.me, remember(account))

/** Retour à la connexion. La page est rechargée : rien du compte précédent ne reste en mémoire. */
export function leave() {
  disconnectEcho()
  window.location.replace('/connexion')
}

export async function logout() {
  // Cet appareil ne doit plus recevoir les messages de ce compte. On n'attend pas plus de 3 secondes.
  await Promise.race([disablePush(), new Promise((resolve) => setTimeout(resolve, 3000))])
  try {
    await api.post('/logout')
  } catch (error) {
    // 401 : la session était déjà fermée.
    if (!(error instanceof ApiError && error.status === 401)) throw error
  }
  leave()
}
