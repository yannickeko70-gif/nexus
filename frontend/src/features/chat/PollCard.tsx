import { t, plural } from '../../i18n'
import { faCheck, faLock, faSquarePollHorizontal } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/Icon'
import { Avatar } from '../../components/ui'
import { api } from '../../lib/api'
import { updateMessage } from '../../lib/cache'
import { firstName, listNames } from '../../lib/format'
import type { Member, Message, Poll } from '../../lib/types'
import { notifyError } from '../../stores/ui'

type Props = { message: Message; poll: Poll; members: Member[]; meId: number; own: boolean; canAct: boolean }

export function PollCard({ message, poll, members, meId, own, canAct }: Props) {
  const mine = poll.options.filter((option) => option.user_ids.includes(meId)).map((option) => option.id)
  const voters = new Set(poll.options.flatMap((option) => option.user_ids)).size
  const best = Math.max(...poll.options.map((option) => option.user_ids.length))
  const muted = own ? 'text-own-muted' : 'text-muted'

  const vote = useMutation({
    mutationFn: (ids: number[]) => api.put<Message>(`/messages/${message.id}/vote`, { option_ids: ids }),
    // Le vote s'affiche tout de suite ; la réponse du serveur le confirme.
    onMutate: (ids) =>
      updateMessage({
        ...message,
        poll: {
          ...poll,
          options: poll.options.map((option) => {
            const others = option.user_ids.filter((id) => id !== meId)
            return { ...option, user_ids: ids.includes(option.id) ? [...others, meId] : others }
          }),
        },
      }),
    onSuccess: updateMessage,
    onError: (error) => {
      updateMessage(message)
      notifyError(error)
    },
  })
  const close = useMutation({ mutationFn: () => api.post<Message>(`/messages/${message.id}/close`), onSuccess: updateMessage, onError: notifyError })

  const choose = (id: number) => {
    if (mine.includes(id)) vote.mutate(mine.filter((item) => item !== id))
    else vote.mutate(poll.multiple ? [...mine, id] : [id])
  }
  const nameOf = (id: number) => (id === meId ? t('Toi') : firstName(members.find((member) => member.id === id) ?? { name: t('Ancien membre') }))

  return (
    <div className="w-80 max-w-full pb-1">
      <p className={`flex items-center gap-1.5 text-xs font-semibold ${muted}`}>
        <Icon icon={poll.closed ? faLock : faSquarePollHorizontal} size={12} />
        {poll.closed ? t('Sondage terminé') : poll.multiple ? t('Sondage, plusieurs réponses possibles') : t('Sondage, une seule réponse')}
      </p>
      <p className="mt-1 mb-2.5 leading-snug font-semibold break-words">{message.body}</p>

      <ul className="space-y-1.5">
        {poll.options.map((option) => {
          const count = option.user_ids.length
          const chosen = mine.includes(option.id)
          const share = voters > 0 ? Math.round((count / voters) * 100) : 0
          return (
            <li key={option.id}>
              <button
                type="button"
                aria-pressed={chosen}
                aria-label={`${option.text}, ${plural(count, '{0} vote', '{0} votes')}`}
                title={count > 0 ? listNames(option.user_ids.map(nameOf)) : undefined}
                disabled={!canAct || poll.closed || vote.isPending}
                onClick={() => choose(option.id)}
                className={`relative block w-full overflow-hidden rounded-[10px] border px-3 py-2 text-left ${chosen ? 'border-accent' : own ? 'border-white/30' : 'border-line'} ${own ? '' : 'bg-surface'}`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 transition-[width] duration-300 ${chosen ? 'bg-accent/20' : 'bg-accent/8'}`}
                  style={{ width: `${share}%` }}
                />
                <span className="relative flex items-center gap-2.5">
                  <span
                    className={`grid size-5 shrink-0 place-items-center border ${poll.multiple ? 'rounded-md' : 'rounded-full'} ${chosen ? 'border-brand bg-brand text-on-brand' : 'border-current opacity-45'}`}
                  >
                    {chosen && <Icon icon={faCheck} size={10} />}
                  </span>
                  <span className={`min-w-0 flex-1 break-words ${poll.closed && count === best && count > 0 ? 'font-bold' : 'font-medium'}`}>
                    {option.text}
                  </span>
                  <span className="flex -space-x-1.5">
                    {option.user_ids.slice(0, 3).map((id) => {
                      const member = members.find((item) => item.id === id)
                      return member && <Avatar key={id} user={member} size={20} />
                    })}
                  </span>
                  <span className={`w-9 shrink-0 text-right text-sm tabular-nums ${muted}`}>{t('{0} %', share)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <p className={`mt-2 flex items-center justify-between gap-3 text-sm ${muted}`}>
        {voters === 0 ? t('Aucun vote pour le moment') : plural(voters, '{0} personne a voté', '{0} personnes ont voté')}
        {own && canAct && !poll.closed && (
          <button type="button" disabled={close.isPending} onClick={() => close.mutate()} className="py-1 font-semibold text-accent hover:underline">
            {t('Terminer')}
          </button>
        )}
      </p>
    </div>
  )
}
