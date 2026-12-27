import { t } from '../../i18n'
import { faStar } from '@fortawesome/free-solid-svg-icons'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { EmptyState } from '../../components/ui'
import { useStars } from '../../hooks/useStars'
import { conversationTitle, formatListDate, messagePreview } from '../../lib/format'
import type { Conversation } from '../../lib/types'

export function StarredMessages({ conversations, meId }: { conversations: Conversation[]; meId: number }) {
  const { data, isPending, isError } = useStars()

  if (isPending) return <p className="px-3 py-6 text-muted">{t('Un instant…')}</p>
  if (isError) return <p className="px-3 py-6 text-danger">{t("Tes messages importants n'ont pas pu être chargés.")}</p>
  if (data.length === 0) {
    return (
      <EmptyState icon={faStar} title={t("Rien d'important pour l'instant")}>
        {t("Une adresse, un code, une bonne nouvelle ? Marque le message d'une étoile pour le retrouver ici.")}
      </EmptyState>
    )
  }

  return (
    <ul className="space-y-0.5">
      {data.map((message) => {
        const conversation = conversations.find((item) => item.id === message.conversation_id)
        return (
          <li key={message.id}>
            <Link to={`/c/${message.conversation_id}?message=${message.id}`} className="flex gap-3 rounded-[10px] px-3 py-2.5 hover:bg-sunken">
              <Icon icon={faStar} size={14} className="mt-1 text-coral" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-semibold">{message.user.id === meId ? t('Toi') : message.user.name}</span>
                  <span className="shrink-0 text-xs text-muted">{formatListDate(message.created_at)}</span>
                </span>
                <span className="line-clamp-2 text-sm break-words">{messagePreview(message)}</span>
                {conversation && <span className="block truncate text-xs text-muted">{conversationTitle(conversation, meId)}</span>}
              </span>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
