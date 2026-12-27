import { faFaceSmile, faImage, faTrashCan } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faCheck, faMicrophone, faSquarePollHorizontal, faPaperPlane, faPaperclip, faPen, faReply, faXmark } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { IconButton } from '../../components/ui'
import { useRecorder } from '../../hooks/useRecorder'
import { api } from '../../lib/api'
import { updateMessage } from '../../lib/cache'
import { EMOJIS, FILE_EXTENSIONS, MAX_FILES, MAX_TOTAL_SIZE, MAX_MESSAGE_LENGTH } from '../../lib/constants'
import { fileIcon } from '../../lib/fileIcon'
import { shrinkImage } from '../../lib/images'
import { formatDuration, formatSize, matches, messagePreview } from '../../lib/format'
import { firstUrl } from '../../lib/text'
import type { Account, Conversation, Member, Message, ReplyPreview } from '../../lib/types'
import { loadPreview, send } from '../../stores/outbox'
import { notify, notifyError } from '../../stores/ui'
import { MentionMenu } from './MentionMenu'
import { PollDialog } from './PollDialog'

export type ComposerMode = { type: 'reply' | 'edit'; message: Message } | null
export type ComposerHandle = { addFiles: (files: File[]) => void }

type Props = {
  ref: Ref<ComposerHandle>
  conversation: Conversation
  me: Account
  mode: ComposerMode
  onModeChange: (mode: ComposerMode) => void
  onTyping: (activity?: 'text' | 'voice') => void
}

const replyPreview = (mode: ComposerMode): ReplyPreview | null => {
  if (mode?.type !== 'reply') return null
  const { id, body, user, attachments } = mode.message
  return {
    id,
    body,
    user_name: user.name,
    has_attachments: attachments.length > 0,
    is_voice: attachments.some((file) => file.voice),
    deleted: false,
  }
}

/** Brouillons gardés quand on passe d'une conversation à l'autre. */
const drafts = new Map<string, string>()

export function Composer({ ref, conversation, me, mode, onModeChange, onTyping }: Props) {
  const conversationId = conversation.id
  const isGroup = conversation.type === 'group'
  const draftKey = `${me.id}:${conversationId}`
  const [text, setText] = useState(() => drafts.get(draftKey) ?? '')
  const [files, setFiles] = useState<File[]>([])
  const filesRef = useRef<File[]>([])
  // Photos en cours de réduction : on attend la fin pour ne pas envoyer le message sans elles.
  const [preparing, setPreparing] = useState(0)
  const changeFiles = (next: File[]) => {
    filesRef.current = next
    setFiles(next)
  }
  const [showEmojis, setShowEmojis] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [polling, setPolling] = useState(false)
  const addArea = useRef<HTMLDivElement>(null)
  // « @ » en cours de frappe : où il commence, et ce qui le suit.
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const [saving, setSaving] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const emojiArea = useRef<HTMLDivElement>(null)
  const editing = mode?.type === 'edit' ? mode.message : null
  const isTouch = window.matchMedia('(pointer: coarse)').matches

  // Début ou fin d'une modification : on met le brouillon de côté, puis on le retrouve.
  const editingId = editing?.id
  const previousEditingId = useRef(editingId)
  useEffect(() => {
    if (previousEditingId.current === editingId) return
    previousEditingId.current = editingId
    setText(editing ? (editing.body ?? '') : (drafts.get(draftKey) ?? ''))
  }, [editingId, editing, draftKey])

  useEffect(() => {
    if (mode) input.current?.focus()
  }, [mode])

  useEffect(() => {
    if (!isTouch) input.current?.focus()
  }, [isTouch])

  useLayoutEffect(() => {
    const element = input.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`
  }, [text])

  useEffect(() => {
    if (!showEmojis && !showAdd) return
    const close = (event: PointerEvent) => {
      if (!emojiArea.current?.contains(event.target as Node)) setShowEmojis(false)
      if (!addArea.current?.contains(event.target as Node)) setShowAdd(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [showEmojis, showAdd])

  const suggestions = mention
    ? conversation.members
        .filter((member) => member.id !== me.id && (matches(member.name, mention.query) || matches(member.username, mention.query)))
        .slice(0, 8)
    : []

  const findMention = (element: HTMLTextAreaElement) => {
    const match = isGroup ? element.value.slice(0, element.selectionStart).match(/(?:^|[^\w@.])@([\w.]*)$/) : null
    setMention(match ? { start: element.selectionStart - match[1].length - 1, query: match[1] } : null)
    setActive(0)
  }

  const pickMention = (person: Member) => {
    if (!mention) return
    const before = `${text.slice(0, mention.start)}@${person.username} `
    // Affiché tout de suite : le curseur est bien placé même si la personne tape sans s'arrêter.
    flushSync(() => {
      change(before + text.slice(mention.start + 1 + mention.query.length))
      setMention(null)
    })
    input.current?.focus()
    input.current?.setSelectionRange(before.length, before.length)
  }

  const change = (value: string) => {
    setText(value)
    if (!editing) drafts.set(draftKey, value)
    if (value.trim()) onTyping()
  }

  const addFiles = async (added: File[]) => {
    if (editing) return notify(t("Termine la modification avant d'ajouter un fichier."))
    const accepted = added.filter((file) => {
      const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
      if (!FILE_EXTENSIONS.includes(extension)) notify(t("« {0} » : ce type de fichier n'est pas accepté.", file.name))
      else if (file.size === 0) notify(t('« {0} » est vide.', file.name))
      else return true
      return false
    })
    setPreparing((count) => count + 1)
    const ready = await Promise.all(accepted.map((file) => shrinkImage(file)))
    setPreparing((count) => count - 1)

    // Une photo réduite a pu en rejoindre d'autres entre-temps : on repart de la liste la plus récente.
    const next = [...filesRef.current]
    for (const file of ready) {
      const total = next.reduce((sum, item) => sum + item.size, file.size)
      if (next.length >= MAX_FILES) notify(t('Maximum : {0} fichiers par message.', MAX_FILES))
      else if (total > MAX_TOTAL_SIZE) notify(t('« {0} » ne tient pas : maximum 4 Mo par message.', file.name))
      else next.push(file)
    }
    changeFiles(next)
    input.current?.focus()
  }
  useImperativeHandle(ref, () => ({ addFiles: (added: File[]) => void addFiles(added) }))

  const body = text.trim()
  const hasContent = editing ? body !== '' || editing.attachments.length > 0 : body !== '' || files.length > 0
  const canSend = hasContent && preparing === 0

  const submit = async () => {
    if (!canSend || saving) return

    if (editing) {
      setSaving(true)
      try {
        const updated = await api.patch<Message>(`/messages/${editing.id}`, { body: body || null })
        updateMessage(updated)
        if (!me.is_guest && !updated.link_preview && firstUrl(updated.body)) void loadPreview(updated)
        onModeChange(null)
      } catch (error) {
        notifyError(error)
      } finally {
        setSaving(false)
      }
      return
    }

    send(
      {
        conversation_id: conversationId,
        body,
        files,
        voice: null,
        reply_to: replyPreview(mode),
      },
      me,
    )
    drafts.delete(draftKey)
    setText('')
    changeFiles([])
    setShowEmojis(false)
    setMention(null)
    onModeChange(null)
  }

  const recorder = useRecorder()

  const isRecording = recorder.isRecording
  useEffect(() => {
    if (!isRecording) return
    onTyping('voice')
    const timer = setInterval(() => onTyping('voice'), 2100)
    return () => clearInterval(timer)
  }, [isRecording, onTyping])

  const startVoice = () => recorder.start().catch(notifyError)

  const sendVoice = async () => {
    const recording = await recorder.stop()
    if (!recording) return notify(t('Trop court ! Garde le micro au moins une seconde.'))
    send({ conversation_id: conversationId, body: '', files: [recording.file], voice: recording.voice, reply_to: replyPreview(mode) }, me)
    onModeChange(null)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (suggestions.length > 0 && !event.nativeEvent.isComposing) {
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
      if (step) {
        event.preventDefault()
        return setActive((active + step + suggestions.length) % suggestions.length)
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        return pickMention(suggestions[active])
      }
      if (event.key === 'Escape') return setMention(null)
    }
    // Au clavier tactile, « Entrée » va à la ligne : on envoie avec le bouton.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && !isTouch) {
      event.preventDefault()
      void submit()
    }
    if (event.key === 'Escape') {
      setShowEmojis(false)
      if (mode) onModeChange(null)
    }
  }

  const insertEmoji = (emoji: string) => {
    const element = input.current
    const start = element?.selectionStart ?? text.length
    const end = element?.selectionEnd ?? text.length
    change((text.slice(0, start) + emoji + text.slice(end)).slice(0, MAX_MESSAGE_LENGTH))
    requestAnimationFrame(() => {
      element?.focus()
      element?.setSelectionRange(start + emoji.length, start + emoji.length)
    })
  }

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
        className="bg-surface px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-7 md:pb-5"
      >
        <div className="relative mx-auto max-w-[52.5rem]">
          {suggestions.length > 0 && <MentionMenu people={suggestions} active={active} onPick={pickMention} />}
          {mode && (
            <div className="mb-2 flex items-center gap-3 rounded-[10px] bg-sunken py-0.5 pr-0.5 pl-3">
              <p className="min-w-0 flex-1 truncate text-sm">
                <Icon icon={mode.type === 'edit' ? faPen : faReply} size={13} className="mr-2 text-accent" />
                <span className="font-semibold">
                  {mode.type === 'edit' ? t('Modifier le message') : t('Répondre à {0}', mode.message.user.name)}
                </span>{' '}
                <span className="text-muted">{messagePreview(mode.message)}</span>
              </p>
              <IconButton label={t('Annuler')} onClick={() => onModeChange(null)} className="text-muted hover:text-ink">
                <Icon icon={faXmark} size={18} />
              </IconButton>
            </div>
          )}

          {preparing > 0 && (
            <p role="status" className="mb-2 text-sm text-muted">
              {t('Préparation des photos…')}
            </p>
          )}

          {files.length > 0 && !editing && (
            <ul className="mb-2 flex flex-wrap gap-2">
              {files.map((file, index) => (
                <FilePreview
                  key={`${file.name}-${file.lastModified}-${index}`}
                  file={file}
                  onRemove={() => changeFiles(files.filter((item) => item !== file))}
                />
              ))}
            </ul>
          )}

          {recorder.isRecording ? (
            <VoiceBar seconds={recorder.seconds} levels={recorder.levels} onCancel={recorder.cancel} onSend={sendVoice} />
          ) : (
            <div className="flex items-end gap-0.5 rounded-[14px] border border-line bg-surface p-1 transition-shadow focus-within:border-accent focus-within:ring-3 focus-within:ring-accent/12">
              <div ref={addArea} className="relative">
                <IconButton
                  label={isGroup ? t('Ajouter') : t('Ajouter des fichiers')}
                  aria-expanded={isGroup ? showAdd : undefined}
                  disabled={!!editing}
                  onClick={() => (isGroup ? setShowAdd((open) => !open) : fileInput.current?.click())}
                  className="text-muted hover:bg-sunken"
                >
                  <Icon icon={faPaperclip} size={17} />
                </IconButton>
                {showAdd && (
                  <div className="pop absolute bottom-12 left-0 z-20 w-56 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
                    <AddItem
                      icon={faImage}
                      label={t('Photo ou fichier')}
                      onClick={() => {
                        setShowAdd(false)
                        fileInput.current?.click()
                      }}
                    />
                    <AddItem
                      icon={faSquarePollHorizontal}
                      label={t('Sondage')}
                      onClick={() => {
                        setShowAdd(false)
                        setPolling(true)
                      }}
                    />
                  </div>
                )}
              </div>
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept={FILE_EXTENSIONS.map((extension) => `.${extension}`).join(',')}
                onChange={(event) => {
                  void addFiles([...(event.target.files ?? [])])
                  event.target.value = ''
                }}
              />

              <div ref={emojiArea} className="relative">
                <IconButton
                  label={t('Insérer un emoji')}
                  aria-expanded={showEmojis}
                  onClick={() => setShowEmojis((open) => !open)}
                  className="text-muted hover:bg-sunken"
                >
                  <Icon icon={faFaceSmile} size={18} />
                </IconButton>
                {showEmojis && (
                  <div className="absolute bottom-12 -left-10 z-20 grid w-72 grid-cols-8 gap-0.5 rounded-xl border border-line bg-surface p-2 shadow-lg">
                    {EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={emoji}
                        onClick={() => insertEmoji(emoji)}
                        className="grid aspect-square place-items-center rounded-md text-xl hover:bg-sunken"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <textarea
                ref={input}
                rows={1}
                value={text}
                maxLength={MAX_MESSAGE_LENGTH}
                onChange={(event) => {
                  change(event.target.value)
                  findMention(event.target)
                }}
                onClick={(event) => findMention(event.currentTarget)}
                onBlur={() => setMention(null)}
                onKeyDown={onKeyDown}
                aria-controls={suggestions.length > 0 ? 'mentions' : undefined}
                aria-activedescendant={suggestions.length > 0 ? `mention-${suggestions[active]?.id}` : undefined}
                onPaste={(event) => {
                  if (event.clipboardData.files.length === 0) return
                  event.preventDefault()
                  void addFiles([...event.clipboardData.files])
                }}
                aria-label={t('Message')}
                placeholder={conversation.message_ttl ? t('Message éphémère…') : t('Écris un message…')}
                className="max-h-40 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base leading-6 outline-none placeholder:text-muted"
              />

              {hasContent || editing ? (
                <button
                  type="submit"
                  disabled={!canSend || saving}
                  aria-label={editing ? t('Enregistrer la modification') : t('Envoyer')}
                  className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand text-white transition-colors hover:bg-brand-deep disabled:bg-sunken disabled:text-muted"
                >
                  <Icon icon={editing ? faCheck : faPaperPlane} size={16} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label={t('Enregistrer un message vocal')}
                  title={t('Enregistrer un message vocal')}
                  onClick={startVoice}
                  className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand text-white transition-colors hover:bg-brand-deep"
                >
                  <Icon icon={faMicrophone} size={16} />
                </button>
              )}
            </div>
          )}
        </div>
      </form>
      {polling && <PollDialog conversationId={conversationId} meId={me.id} onClose={() => setPolling(false)} />}
    </>
  )
}

const AddItem = ({ icon, label, onClick }: { icon: IconDefinition; label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3.5 rounded-xl px-3 text-left font-medium hover:bg-sunken">
    <Icon icon={icon} size={17} className="text-accent" /> {label}
  </button>
)

type VoiceBarProps = { seconds: number; levels: number[]; onCancel: () => void; onSend: () => void }

function VoiceBar({ seconds, levels, onCancel, onSend }: VoiceBarProps) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] border border-line bg-surface p-1">
      <IconButton label={t("Supprimer l'enregistrement")} onClick={onCancel} className="text-danger hover:bg-danger/10">
        <Icon icon={faTrashCan} size={18} />
      </IconButton>
      <span className="flex items-center gap-2 font-medium tabular-nums" role="timer">
        <span className="recording size-2.5 rounded-full bg-danger" />
        {formatDuration(seconds)}
      </span>
      <span className="flex h-9 min-w-0 flex-1 items-center justify-end gap-[3px] overflow-hidden" aria-hidden="true">
        {levels.map((level, index) => (
          <span key={index} className="w-[3px] shrink-0 rounded-full bg-accent" style={{ height: `${Math.min(100, 10 + level * 400)}%` }} />
        ))}
      </span>
      <button
        type="button"
        aria-label={t('Envoyer le message vocal')}
        onClick={onSend}
        className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand text-white transition-colors hover:bg-brand-deep"
      >
        <Icon icon={faPaperPlane} size={16} />
      </button>
    </div>
  )
}

function FilePreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const url = useMemo(() => (file.type.startsWith('image/') ? URL.createObjectURL(file) : null), [file])
  useEffect(() => () => void (url && setTimeout(() => URL.revokeObjectURL(url), 1000)), [url])

  return (
    <li className="flex items-center gap-2 rounded-lg bg-sunken p-1.5">
      {url ? (
        <img src={url} alt="" className="size-10 rounded-md object-cover" />
      ) : (
        <Icon icon={fileIcon(file)} size={24} className="mx-2 text-accent" aria-hidden="true" />
      )}
      <span className="max-w-36 text-sm">
        <span className="block truncate font-medium">{file.name}</span>
        <span className="text-muted">{formatSize(file.size)}</span>
      </span>
      <IconButton label={t('Retirer {0}', file.name)} onClick={onRemove} className="text-muted hover:text-ink">
        <Icon icon={faXmark} size={16} />
      </IconButton>
    </li>
  )
}
