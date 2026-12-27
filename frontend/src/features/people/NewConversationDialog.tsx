import { t } from '../../i18n'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { faCheck, faUser, faUserGroup } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { Button, Dialog, Field, Notice } from '../../components/ui'
import { api } from '../../lib/api'
import { putConversation } from '../../lib/cache'
import type { Conversation, User } from '../../lib/types'
import { PeoplePicker } from './PeoplePicker'

type Request = { type: 'direct'; user_id: number } | { type: 'group'; name: string; user_ids: number[] }

export function NewConversationDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [kind, setKind] = useState<'direct' | 'group'>('direct')
  const [name, setName] = useState('')
  const [members, setMembers] = useState<User[]>([])

  const create = useMutation({
    mutationFn: (request: Request) => api.post<Conversation>('/conversations', request),
    onSuccess: (conversation) => {
      putConversation(conversation)
      onClose()
      navigate(`/c/${conversation.id}`)
    },
  })

  const toggle = (user: User) =>
    setMembers((list) => (list.some((item) => item.id === user.id) ? list.filter((item) => item.id !== user.id) : [...list, user]))

  return (
    <Dialog title={t('Nouvelle conversation')} onClose={onClose}>
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-[10px] bg-sunken p-1" role="group" aria-label={t('Type de conversation')}>
        {(['direct', 'group'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`flex min-h-10 items-center justify-center gap-2 rounded-md font-semibold ${kind === value ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
          >
            <Icon icon={value === 'direct' ? faUser : faUserGroup} size={14} /> {value === 'direct' ? t('Message privé') : t('Groupe')}
          </button>
        ))}
      </div>

      {kind === 'direct' ? (
        <PeoplePicker key="direct" onToggle={(user) => !create.isPending && create.mutate({ type: 'direct', user_id: user.id })} />
      ) : (
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault()
            create.mutate({ type: 'group', name: name.trim(), user_ids: members.map((user) => user.id) })
          }}
        >
          <Field
            label={t('Nom du groupe')}
            icon={faUserGroup}
            placeholder={t('Vacances, projet, famille…')}
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
          />
          <PeoplePicker key="group" selected={members} onToggle={toggle} />
          <Button type="submit" className="w-full" busy={create.isPending} disabled={!name.trim() || members.length === 0}>
            <Icon icon={faCheck} size={16} /> {t('Créer le groupe')}
          </Button>
        </form>
      )}

      {create.isError && (
        <div className="mt-3">
          <Notice>{create.error.message}</Notice>
        </div>
      )}
    </Dialog>
  )
}
