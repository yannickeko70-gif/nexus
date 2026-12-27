import { faCopy, faStar, faTrashCan } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faPen, faReply, faShare, faThumbtack } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { toggleStar } from '../../hooks/useStars'
import { REACTIONS } from '../../lib/constants'
import type { Message } from '../../lib/types'
import { notify } from '../../stores/ui'

export type MessageHandlers = {
  onReply: (message: Message) => void
  onEdit: (message: Message) => void
  onDelete: (message: Message) => void
  onForward: (message: Message) => void
  onReact: (message: Message, emoji: string) => void
  onPin: (message: Message, pinned: boolean) => void
}

type Props = MessageHandlers & {
  message: Message
  own: boolean
  canAct: boolean
  canDelete: boolean
  starred: boolean
  pinned: boolean
  canPin: boolean
  /** Referme le menu ou le panneau après chaque choix. */
  onClose: () => void
  large?: boolean
}

export function MessageActions({ message, own, canAct, canDelete, starred, pinned, canPin, onClose, large = false, ...actions }: Props) {
  const run = (action: () => void) => () => {
    onClose()
    action()
  }
  const isVoice = message.attachments.some((file) => file.voice)

  const copy = () =>
    navigator.clipboard?.writeText(message.body!).then(
      () => notify(t('Texte copié'), 'success'),
      () => notify(t("Le texte n'a pas pu être copié."), 'error'),
    )

  const items: ({ label: string; icon: IconDefinition; action: () => void; danger?: boolean } | false)[] = [
    canAct && { label: t('Répondre'), icon: faReply, action: () => actions.onReply(message) },
    !message.poll && { label: t('Transférer'), icon: faShare, action: () => actions.onForward(message) },
    canPin && { label: pinned ? t('Désépingler') : t('Épingler en haut'), icon: faThumbtack, action: () => actions.onPin(message, pinned) },
    { label: starred ? t('Retirer des importants') : t('Marquer comme important'), icon: faStar, action: () => void toggleStar(message, starred) },
    message.body !== null && { label: t('Copier le texte'), icon: faCopy, action: copy },
    own && canAct && !isVoice && !message.poll && { label: t('Modifier'), icon: faPen, action: () => actions.onEdit(message) },
    canDelete && { label: t('Supprimer'), icon: faTrashCan, action: () => actions.onDelete(message), danger: true },
  ]

  return (
    <>
      {canAct && <ReactionRow large={large} onPick={(emoji) => run(() => actions.onReact(message, emoji))()} />}
      <ul className={canAct ? 'mt-1 border-t border-line pt-1' : ''}>
        {items.map(
          (item) =>
            item && (
              <li key={item.label}>
                <button
                  type="button"
                  onClick={run(item.action)}
                  className={`flex w-full items-center gap-3.5 rounded-xl px-3.5 text-left font-medium hover:bg-sunken active:bg-sunken ${large ? 'min-h-12' : 'min-h-10 text-[15px]'} ${item.danger ? 'text-danger' : ''}`}
                >
                  <Icon icon={item.icon} size={16} className={item.danger ? '' : 'text-muted'} />
                  {item.label}
                </button>
              </li>
            ),
        )}
      </ul>
    </>
  )
}

export function ReactionRow({ large, onPick }: { large?: boolean; onPick: (emoji: string) => void }) {
  return (
    <div className="flex justify-between">
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-label={t('Réagir avec {0}', emoji)}
          onClick={() => onPick(emoji)}
          className={`grid place-items-center rounded-xl hover:bg-sunken active:bg-sunken ${large ? 'size-11 text-2xl' : 'size-9 text-xl'}`}
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}
