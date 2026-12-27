import { t } from '../../i18n'
import { useQuery } from '@tanstack/react-query'
import { faCheck, faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useState } from 'react'
import { Avatar, Field } from '../../components/ui'
import { useDebounced } from '../../hooks/useDebounced'
import { api } from '../../lib/api'
import type { User } from '../../lib/types'

type Props = {
  /** Personnes choisies. Sans cette liste, un clic choisit directement une personne. */
  selected?: User[]
  excluded?: number[]
  onToggle: (user: User) => void
}

export function PeoplePicker({ selected, excluded = [], onToggle }: Props) {
  const [text, setText] = useState('')
  const term = useDebounced(text.trim(), 250)
  const { data, isFetching, isError } = useQuery({
    queryKey: ['people', term],
    queryFn: () => api.get<User[]>(`/users?search=${encodeURIComponent(term)}`),
    enabled: term.length >= 2,
    staleTime: 30_000,
  })
  const people = data?.filter((user) => !excluded.includes(user.id))

  return (
    <div>
      <Field
        label={t('Chercher une personne')}
        icon={faMagnifyingGlass}
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={t('Nom ou pseudo')}
        autoFocus
      />

      {selected && selected.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {selected.map((user) => (
            <li key={user.id}>
              <button
                type="button"
                onClick={() => onToggle(user)}
                className="flex items-center gap-1.5 rounded-full bg-sunken py-1 pr-2 pl-3 text-sm font-medium"
              >
                {user.name} <Icon icon={faXmark} size={15} aria-hidden="true" />
                <span className="sr-only">{t('Retirer')}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 h-56 overflow-y-auto" aria-live="polite">
        {term.length < 2 && <p className="py-2 text-muted">{t('Tape au moins deux lettres pour commencer.')}</p>}
        {term.length >= 2 && isFetching && !data && <p className="py-2 text-muted">{t('Recherche…')}</p>}
        {isError && <p className="py-2 text-danger">{t('La recherche a échoué. Réessaie.')}</p>}
        {people?.length === 0 && <p className="py-2 text-muted">{t('Personne ne correspond à « {0} ».', term)}</p>}
        <ul>
          {people?.map((user) => {
            const isSelected = selected?.some((item) => item.id === user.id)
            return (
              <li key={user.id}>
                <button
                  type="button"
                  onClick={() => onToggle(user)}
                  aria-pressed={selected ? isSelected : undefined}
                  className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunken"
                >
                  <Avatar user={user} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{user.name}</span>
                    <span className="block truncate text-sm text-muted">
                      @{user.username}
                      {user.is_demo && ` ${t('(contact fictif)')}`}
                    </span>
                  </span>
                  {isSelected && <Icon icon={faCheck} size={20} className="text-accent" aria-hidden="true" />}
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
