import { useQuery } from '@tanstack/react-query'
import { api, ApiError } from '../lib/api'
import { keys, queryClient } from '../lib/cache'
import { configureEcho, disconnectEcho } from '../lib/echo'
import type { Account } from '../lib/types'
import { useOutbox } from '../stores/outbox'

const remember = (account: Account) => {
  configureEcho(account.realtime)
  return account
}

/** Compte connecté : undefined pendant le chargement, null si personne n'est connecté. */
export const useAccount = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: () =>
      api.get<Account>('/user').then(remember).catch((error) => {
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

/** Efface tout ce qui appartient au compte, pour que le suivant ne voie rien du précédent. */
export function clearSession() {
  disconnectEcho()
  useOutbox.setState({ items: [] })
  queryClient.setQueryData(keys.me, null)
  queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== keys.me[0] })
}

export async function logout() {
  await api.post('/logout')
  clearSession()
}
