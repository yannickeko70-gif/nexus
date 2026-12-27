import { t } from '../../i18n'
import { useMutation, useQuery } from '@tanstack/react-query'
import { faBan } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { Avatar, Button } from '../../components/ui'
import { api } from '../../lib/api'
import { keys, queryClient } from '../../lib/cache'
import type { User } from '../../lib/types'
import { notifyError } from '../../stores/ui'

const key = ['blocks']

export function BlockedPeople() {
  const { data } = useQuery({ queryKey: key, queryFn: () => api.get<User[]>('/blocks'), staleTime: 0 })
  const unblock = useMutation({
    mutationFn: (user: User) => api.delete(`/users/${user.id}/block`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key })
      void queryClient.invalidateQueries({ queryKey: keys.conversations })
    },
    onError: notifyError,
  })

  return (
    <section>
      <h4 className="mb-2 flex items-center gap-2.5 font-semibold">
        <Icon icon={faBan} size={15} className="text-accent" /> {t('Personnes bloquées')}
      </h4>
      {data?.length === 0 && <p className="text-sm text-muted">{t("Tu n'as bloqué personne.")}</p>}
      <ul className="space-y-2">
        {data?.map((user) => (
          <li key={user.id} className="flex items-center gap-3">
            <Avatar user={user} size={38} />
            <span className="min-w-0 flex-1 truncate font-medium">{user.name}</span>
            <Button variant="quiet" disabled={unblock.isPending} onClick={() => unblock.mutate(user)}>
              {t('Débloquer')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
