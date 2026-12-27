import { t } from '../../i18n'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { useDebounced } from '../../hooks/useDebounced'
import { api } from '../../lib/api'
import { conversationTitle, formatListDate } from '../../lib/format'
import type { Conversation, Message } from '../../lib/types'

type Props = { text: string; meId: number; conversations: Conversation[]; conversationId?: number }

/** Messages qui contiennent le texte cherché. Un clic ouvre la conversation au bon endroit. */
export function MessageResults({ text, meId, conversations, conversationId }: Props) {
  const term = useDebounced(text.trim(), 300)
  const { data, isFetching, isError } = useQuery({
    queryKey: ['search', term, conversationId ?? null],
    queryFn: () => api.get<Message[]>(`/search?q=${encodeURIComponent(term)}${conversationId ? `&conversation_id=${conversationId}` : ''}`),
    enabled: term.length >= 2,
    staleTime: 0,
  })

  if (term.length < 2) return conversationId ? <p className="px-3 py-2 text-sm text-muted">{t('Écris au moins deux lettres.')}</p> : null

  return (
    <div aria-live="polite">
      {isFetching && !data && <p className="px-3 py-2 text-sm text-muted">{t('Recherche…')}</p>}
      {isError && <p className="px-3 py-2 text-sm text-danger">{t('La recherche a échoué. Réessaie.')}</p>}
      {data?.length === 0 && <p className="px-3 py-2 text-sm text-muted">{t('Aucun message ne contient « {0} ».', term)}</p>}
      <ul>
        {data?.map((message) => {
          const conversation = conversations.find((item) => item.id === message.conversation_id)
          return (
            <li key={message.id}>
              <Link to={`/c/${message.conversation_id}?message=${message.id}`} className="block rounded-xl px-3 py-2.5 hover:bg-sunken">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-semibold">
                    {conversationId
                      ? message.user.id === meId
                        ? t('Toi')
                        : message.user.name
                      : conversation
                        ? conversationTitle(conversation, meId)
                        : message.user.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted">{formatListDate(message.created_at)}</span>
                </span>
                <Excerpt text={message.body ?? ''} term={term} />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Excerpt({ text, term }: { text: string; term: string }) {
  const index = text.toLowerCase().indexOf(term.toLowerCase())
  const start = Math.max(0, index - 24)
  return (
    <span className="line-clamp-2 text-sm break-words text-muted">
      {start > 0 && '…'}
      {text.slice(start, index)}
      <mark className="rounded bg-coral/35 text-ink">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length, index + 120)}
    </span>
  )
}
