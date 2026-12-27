import { t } from '../../i18n'
import { faCirclePlus, faSquarePollHorizontal, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Button, Dialog, Field, IconButton, Notice, Switch } from '../../components/ui'
import { api } from '../../lib/api'
import { addMessage } from '../../lib/cache'
import type { Message } from '../../lib/types'

/** À garder identique à Poll::MAX_OPTIONS dans l'API. */
const MAX_OPTIONS = 10

export function PollDialog({ conversationId, meId, onClose }: { conversationId: number; meId: number; onClose: () => void }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [multiple, setMultiple] = useState(false)
  const filled = options.map((option) => option.trim()).filter(Boolean)

  const create = useMutation({
    mutationFn: () => api.post<Message>(`/conversations/${conversationId}/polls`, { question: question.trim(), options: filled, multiple }),
    onSuccess: (message) => {
      addMessage(message, meId)
      onClose()
    },
  })

  return (
    <Dialog title={t('Nouveau sondage')} onClose={onClose}>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault()
          create.mutate()
        }}
      >
        <Field
          label={t('Ta question')}
          icon={faSquarePollHorizontal}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          maxLength={300}
          placeholder={t('On se retrouve quand ?')}
          autoFocus
        />
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">{t('Réponses possibles')}</legend>
          <ul className="space-y-2">
            {options.map((option, index) => (
              <li key={index} className="flex items-center gap-1">
                <input
                  aria-label={t('Réponse {0}', index + 1)}
                  value={option}
                  maxLength={100}
                  placeholder={index < 2 ? [t('Samedi'), t('Dimanche')][index] : t('Autre réponse')}
                  onChange={(event) => setOptions(options.map((item, position) => (position === index ? event.target.value : item)))}
                  className="field"
                />
                {options.length > 2 && (
                  <IconButton
                    label={t('Retirer la réponse {0}', index + 1)}
                    onClick={() => setOptions(options.filter((_, position) => position !== index))}
                    className="text-muted hover:bg-sunken"
                  >
                    <Icon icon={faXmark} size={16} />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
          {options.length < MAX_OPTIONS && (
            <button
              type="button"
              onClick={() => setOptions([...options, ''])}
              className="mt-2 flex min-h-10 items-center gap-2 text-sm font-semibold text-accent"
            >
              <Icon icon={faCirclePlus} size={16} /> {t('Ajouter une réponse')}
            </button>
          )}
        </fieldset>
        <div className="flex items-center gap-3">
          <span className="flex-1 font-medium">{t('Plusieurs réponses possibles')}</span>
          <Switch label={t('Plusieurs réponses possibles')} checked={multiple} onChange={setMultiple} />
        </div>
        {create.isError && <Notice>{create.error.message}</Notice>}
        <Button type="submit" className="w-full" busy={create.isPending} disabled={!question.trim() || filled.length < 2}>
          <Icon icon={faSquarePollHorizontal} size={16} /> {t('Lancer le sondage')}
        </Button>
      </form>
    </Dialog>
  )
}
