import { t } from '../i18n'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { keys, queryClient } from '../lib/cache'
import type { Message } from '../lib/types'
import { notify, notifyError } from '../stores/ui'

/** Mes messages importants, le plus récemment marqué en premier. */
export const useStars = () => useQuery({ queryKey: keys.stars, queryFn: () => api.get<Message[]>('/stars') })

export async function toggleStar(message: Message, starred: boolean) {
  const update = (on: boolean) =>
    queryClient.setQueryData<Message[]>(keys.stars, (list = []) => {
      const others = list.filter((item) => item.id !== message.id)
      return on ? [message, ...others] : others
    })

  update(!starred)
  try {
    if (starred) await api.delete(`/messages/${message.id}/star`)
    else await api.post(`/messages/${message.id}/star`)
    notify(starred ? t('Retiré de tes messages importants') : t('Ajouté à tes messages importants'), 'success')
  } catch (error) {
    update(starred)
    notifyError(error)
  }
}
