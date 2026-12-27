import { faMoon, faSun } from '@fortawesome/free-regular-svg-icons'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faGear, faMagnifyingGlass, faPenToSquare } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { ConversationAvatar } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { useConversations } from '../../hooks/useChat'
import { t } from '../../i18n'
import { conversationTitle, matches } from '../../lib/format'
import { isDark, openDialog, setTheme } from '../../stores/ui'

type Item = { id: string; label: string; visual: ReactNode; run: () => void }

const action = (id: string, label: string, icon: IconDefinition, run: () => void): Item => ({
  id,
  label,
  run,
  visual: (
    <span className="grid size-8 place-items-center rounded-full bg-sunken text-muted">
      <Icon icon={icon} size={14} />
    </span>
  ),
})

/** Ctrl K : aller à une conversation ou lancer une action sans quitter le clavier. */
export function QuickSwitch({ onClose }: { onClose: () => void }) {
  const me = useMe()
  const navigate = useNavigate()
  const { data: conversations = [] } = useConversations()
  const [text, setText] = useState('')
  const [active, setActive] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const dark = isDark()

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
    return () => element?.close()
  }, [])

  const found = conversations
    .filter((conversation) => matches(conversationTitle(conversation, me.id), text))
    .slice(0, 6)
    .map((conversation) => ({
      id: `conversation-${conversation.id}`,
      label: conversationTitle(conversation, me.id),
      visual: <ConversationAvatar conversation={conversation} meId={me.id} size={32} />,
      run: () => navigate(`/c/${conversation.id}`),
    }))
  const actions = [
    action('new', t('Nouvelle conversation'), faPenToSquare, () => openDialog('new')),
    action('settings', t('Réglages'), faGear, () => openDialog('settings')),
    action('theme', dark ? t('Passer au thème clair') : t('Passer au thème sombre'), dark ? faSun : faMoon, () => setTheme(dark ? 'light' : 'dark')),
  ].filter((item) => matches(item.label, text))
  const items: Item[] = [...found, ...actions]

  const choose = (item: Item | undefined) => {
    if (!item) return
    onClose()
    item.run()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && items.length > 0) {
      event.preventDefault()
      setActive((active + step + items.length) % items.length)
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      choose(items[active])
    }
  }

  const row = (item: Item, index: number) => (
    <li
      key={item.id}
      id={`quick-${item.id}`}
      role="option"
      aria-selected={index === active}
      onPointerMove={() => setActive(index)}
      onClick={() => choose(item)}
      className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-2.5 ${index === active ? 'bg-accent/10' : ''}`}
    >
      {item.visual}
      <span className="min-w-0 flex-1 truncate font-medium">{item.label}</span>
    </li>
  )

  return (
    <dialog
      ref={dialog}
      aria-label={t('Recherche rapide')}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      className="pop mt-[14vh] w-[min(34rem,calc(100vw-2rem))] rounded-2xl bg-surface text-ink shadow-2xl"
    >
      <label className="flex items-center gap-3 border-b border-line px-4">
        <Icon icon={faMagnifyingGlass} size={15} className="text-muted" />
        <span className="sr-only">{t('Aller à une conversation ou une action')}</span>
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls="quick-results"
          aria-activedescendant={items[active] ? `quick-${items[active].id}` : undefined}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder={t('Où veux-tu aller ?')}
          autoFocus
          className="min-h-14 w-full bg-transparent text-base outline-none placeholder:text-muted"
        />
      </label>
      <ul id="quick-results" role="listbox" aria-label={t('Résultats')} className="max-h-[50vh] overflow-y-auto p-2">
        {found.map(row)}
        {found.length > 0 && actions.length > 0 && <li role="presentation" className="my-2 border-t border-line" />}
        {actions.map((item, index) => row(item, found.length + index))}
        {items.length === 0 && (
          <li role="presentation" className="px-3 py-6 text-center text-muted">
            {t('Rien ne correspond à « {0} ».', text.trim())}
          </li>
        )}
      </ul>
    </dialog>
  )
}
