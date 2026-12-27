import { t } from '../../i18n'
import { faCheck } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/Icon'
import { Dialog, Ticks } from '../../components/ui'
import { api } from '../../lib/api'
import { putConversation } from '../../lib/cache'
import { THEMES, WALLPAPERS } from '../../lib/themes'
import type { Conversation } from '../../lib/types'
import { notifyError } from '../../stores/ui'

/** Couleur et fond de la conversation. Chacun choisit les siens. */
export function ChatStyleDialog({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const save = useMutation({
    mutationFn: (values: { theme?: string | null; wallpaper?: string | null }) =>
      api.patch<Conversation>(`/conversations/${conversation.id}/settings`, values),
    onMutate: (values) => putConversation({ ...conversation, ...values }),
    onSuccess: putConversation,
    onError: (error) => {
      putConversation(conversation)
      notifyError(error)
    },
  })

  return (
    <Dialog title={t('Couleur et fond')} onClose={onClose}>
      <div
        data-chat-theme={conversation.theme}
        data-wallpaper={conversation.wallpaper}
        className="wallpaper flex flex-col gap-1.5 rounded-2xl border border-line bg-surface p-4"
        aria-hidden="true"
      >
        <span className="w-fit rounded-2xl rounded-bl-[5px] bg-bubble px-3.5 py-2">{t('Tu aimes cette couleur ?')}</span>
        <span className="own-bubble w-fit self-end rounded-2xl rounded-br-[5px] px-3.5 py-2">{t('Oui, on la garde !')}</span>
        <span className="self-end">
          <Ticks status="read" size={12} />
        </span>
      </div>

      <h3 className="mt-6 mb-2.5 font-semibold">{t('Couleur')}</h3>
      <div className="grid grid-cols-7" role="group" aria-label={t('Couleur')}>
        {THEMES.map(({ value, label }) => (
          <button
            key={label}
            type="button"
            data-chat-theme={value}
            aria-pressed={conversation.theme === value}
            onClick={() => save.mutate({ theme: value })}
            className="flex flex-col items-center gap-1.5 text-[11px] font-medium"
          >
            <span className="grid size-9 place-items-center rounded-full bg-brand text-white">
              {conversation.theme === value && <Icon icon={faCheck} size={14} />}
            </span>
            {label}
          </button>
        ))}
      </div>

      <h3 className="mt-6 mb-2.5 font-semibold">{t('Fond')}</h3>
      <div className="grid grid-cols-5 gap-2" role="group" aria-label={t('Fond')} data-chat-theme={conversation.theme}>
        {WALLPAPERS.map(({ value, label }) => (
          <button
            key={label}
            type="button"
            aria-pressed={conversation.wallpaper === value}
            onClick={() => save.mutate({ wallpaper: value })}
            className="flex flex-col items-center gap-1.5 text-xs font-medium"
          >
            <span
              data-wallpaper={value}
              className={`wallpaper block h-16 w-full rounded-xl border-2 bg-surface ${conversation.wallpaper === value ? 'border-accent' : 'border-line'}`}
            />
            {label}
          </button>
        ))}
      </div>
      <p className="mt-5 text-sm text-muted">{t('Toi seul vois ces changements.')}</p>
    </Dialog>
  )
}
