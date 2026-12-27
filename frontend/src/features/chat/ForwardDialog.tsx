import { t } from '../../i18n'
import { useMutation } from '@tanstack/react-query'
import { faCheck, faMagnifyingGlass, faShare } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Button, ConversationAvatar, Dialog, Field } from '../../components/ui'
import { useConversations } from '../../hooks/useChat'
import { api } from '../../lib/api'
import { addMessage } from '../../lib/cache'
import { conversationTitle, matches, messagePreview } from '../../lib/format'
import type { Message } from '../../lib/types'
import { notify, notifyError } from '../../stores/ui'

const MAX = 5

export function ForwardDialog({ message, meId, onClose }: { message: Message; meId: number; onClose: () => void }) {
  const { data: conversations = [] } = useConversations()
  const [text, setText] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const visible = conversations.filter((item) => item.write_block === null && matches(conversationTitle(item, meId), text))

  const forward = useMutation({
    mutationFn: () => api.post<Message[]>(`/messages/${message.id}/forward`, { conversation_ids: selected }),
    onSuccess: (sent) => {
      sent.forEach((item) => addMessage(item, meId))
      notify(t('Message transféré'), 'success')
      onClose()
    },
    onError: notifyError,
  })

  const toggle = (id: number) => {
    if (selected.includes(id)) setSelected(selected.filter((item) => item !== id))
    else if (selected.length < MAX) setSelected([...selected, id])
    else notify(t('Tu peux choisir {0} conversations à la fois.', MAX))
  }

  return (
    <Dialog title={t('Transférer à…')} onClose={onClose}>
      <p className="mb-4 line-clamp-2 rounded-xl bg-sunken px-3.5 py-2.5 text-sm text-muted">{messagePreview(message)}</p>
      <Field
        label={t('Chercher une conversation')}
        icon={faMagnifyingGlass}
        type="search"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <ul className="mt-3 h-64 overflow-y-auto">
        {visible.length === 0 && <li className="py-3 text-muted">{t('Aucune conversation ne correspond.')}</li>}
        {visible.map((item) => {
          const isSelected = selected.includes(item.id)
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggle(item.id)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-sunken"
              >
                <ConversationAvatar conversation={item} meId={meId} size={40} />
                <span className="min-w-0 flex-1 truncate font-semibold">{conversationTitle(item, meId)}</span>
                <span
                  className={`grid size-6 place-items-center rounded-full border ${isSelected ? 'border-brand bg-brand text-white' : 'border-line'}`}
                >
                  {isSelected && <Icon icon={faCheck} size={12} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <Button className="mt-4 w-full" busy={forward.isPending} disabled={selected.length === 0} onClick={() => forward.mutate()}>
        <Icon icon={faShare} size={16} /> {t('Transférer')}
      </Button>
    </Dialog>
  )
}
