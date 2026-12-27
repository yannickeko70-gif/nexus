import { t } from '../../i18n'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCheckDouble, faClock } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/Icon'
import { Switch } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { keys, queryClient } from '../../lib/cache'
import type { Account } from '../../lib/types'
import { setOnline } from '../../stores/presence'
import { notifyError } from '../../stores/ui'
import { BlockedPeople } from './BlockedPeople'

export function PrivacySettings({ me }: { me: Account }) {
  const save = useMutation({
    mutationFn: (values: { hide_last_seen?: boolean; hide_read?: boolean }) => api.patch<Account>('/user/privacy', values),
    onSuccess: (account) => {
      setAccount(account)
      if (account.hide_last_seen) setOnline([])
      void queryClient.invalidateQueries({ queryKey: keys.conversations })
    },
    onError: notifyError,
  })

  return (
    <div className="space-y-6">
      <div className="divide-y divide-line rounded-2xl border border-line">
        <Row
          icon={faClock}
          title={t('Montrer ma présence')}
          text={t('Les autres voient quand tu es en ligne et ta dernière visite. Si tu coupes, tu ne vois plus non plus qui est en ligne.')}
          checked={!me.hide_last_seen}
          disabled={save.isPending}
          onChange={(on) => save.mutate({ hide_last_seen: !on })}
        />
        <Row
          icon={faCheckDouble}
          title={t('Confirmations de lecture')}
          text={t('Les coches bleues. Si tu les coupes, tu ne vois plus celles des autres non plus.')}
          checked={!me.hide_read}
          disabled={save.isPending}
          onChange={(on) => save.mutate({ hide_read: !on })}
        />
      </div>
      <BlockedPeople />
    </div>
  )
}

type RowProps = { icon: IconDefinition; title: string; text: string; checked: boolean; disabled: boolean; onChange: (on: boolean) => void }

const Row = ({ icon, title, text, ...toggle }: RowProps) => (
  <div className="flex items-start gap-3.5 px-4 py-3.5">
    <Icon icon={icon} size={17} className="mt-1 text-accent" />
    <div className="flex-1">
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-muted">{text}</p>
    </div>
    <Switch label={title} {...toggle} />
  </div>
)
