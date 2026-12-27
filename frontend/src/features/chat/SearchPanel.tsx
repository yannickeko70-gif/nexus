import { t } from '../../i18n'
import { faMagnifyingGlass, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { IconButton } from '../../components/ui'
import type { Conversation } from '../../lib/types'
import { MessageResults } from '../sidebar/MessageResults'

export function SearchPanel({ conversation, meId, onClose }: { conversation: Conversation; meId: number; onClose: () => void }) {
  const [text, setText] = useState('')

  return (
    <aside
      aria-label={t('Rechercher dans la conversation')}
      className="fixed inset-x-0 bottom-0 z-30 flex h-[60dvh] flex-col rounded-t-2xl border-line bg-surface shadow-2xl lg:static lg:h-auto lg:w-[21rem] lg:shrink-0 lg:rounded-none lg:border-l lg:shadow-none"
    >
      <header className="flex items-center justify-between px-5 py-3">
        <h2 className="text-base">{t('Rechercher')}</h2>
        <IconButton label={t('Fermer')} onClick={onClose} className="text-muted hover:bg-sunken">
          <Icon icon={faXmark} />
        </IconButton>
      </header>
      <label className="mx-4 mb-3 flex items-center gap-2.5 rounded-[10px] bg-sunken px-3.5 focus-within:ring-2 focus-within:ring-accent">
        <Icon icon={faMagnifyingGlass} size={15} className="text-muted" />
        <span className="sr-only">{t('Texte à chercher dans cette conversation')}</span>
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={t('Dans cette conversation')}
          autoFocus
          className="w-full bg-transparent py-2.5 text-base outline-none placeholder:text-muted sm:text-[15px]"
        />
      </label>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-4">
        <MessageResults text={text} meId={meId} conversations={[conversation]} conversationId={conversation.id} />
      </div>
    </aside>
  )
}
