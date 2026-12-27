import { t } from '../../i18n'
import { faThumbtack, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { IconButton } from '../../components/ui'
import { messagePreview } from '../../lib/format'
import type { Message } from '../../lib/types'

/** Message épinglé, toujours visible en haut de la discussion. */
export function PinnedBar({ message, canUnpin, onUnpin }: { message: Message; canUnpin: boolean; onUnpin: () => void }) {
  const navigate = useNavigate()

  return (
    <div className="flex items-center gap-1 border-b border-line bg-surface pr-3 md:pr-5">
      <button
        type="button"
        onClick={() => navigate(`/c/${message.conversation_id}?message=${message.id}`, { replace: true })}
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-1.5 pl-5 text-left hover:bg-sunken md:pl-7"
      >
        <Icon icon={faThumbtack} size={14} className="text-accent" />
        <span className="min-w-0 text-sm">
          <span className="block font-semibold text-accent">{t('Message épinglé')}</span>
          <span className="block truncate">
            <span className="text-muted">{t('{0} :', message.user.name)} </span>
            {messagePreview(message)}
          </span>
        </span>
      </button>
      {canUnpin && (
        <IconButton label={t('Désépingler le message')} onClick={onUnpin} className="text-muted hover:bg-sunken">
          <Icon icon={faXmark} size={16} />
        </IconButton>
      )}
    </div>
  )
}
