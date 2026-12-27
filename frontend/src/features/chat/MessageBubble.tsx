import { faClock, faCopy, faFaceSmile, faFileLines, faMicrophone, faPen, faReply, faTrashCan } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Avatar, Ticks, type Delivery } from '../../components/ui'
import { REACTIONS } from '../../lib/constants'
import { firstName, formatDuration, formatSize, formatTime, listNames, replyText } from '../../lib/format'
import type { Account, Attachment, Member, Message, ReplyPreview } from '../../lib/types'
import { discard, retry, type OutgoingMessage } from '../../stores/outbox'
import { notify } from '../../stores/ui'
import type { LightboxImage } from './Lightbox'
import { VoicePlayer } from './VoicePlayer'

type Props = {
  message: Message
  meId: number
  members: Member[]
  isGroup: boolean
  canDelete: boolean
  isFirst: boolean
  isLast: boolean
  canAct: boolean
  delivery: Delivery
  isFound: boolean
  onJump: (id: number) => void
  onOpenImage: (image: LightboxImage) => void
  onReply: (message: Message) => void
  onEdit: (message: Message) => void
  onDelete: (message: Message) => void
  onReact: (message: Message, emoji: string) => void
}

const bubbleShape = (own: boolean, isLast: boolean) =>
  `rounded-2xl ${isLast ? (own ? 'rounded-br-[5px]' : 'rounded-bl-[5px]') : ''} ${own ? 'bg-own text-own-ink' : 'bg-surface text-ink'}`

export function MessageBubble(props: Props) {
  const { message, meId, members, isGroup, canDelete, isFirst, isLast, canAct, delivery, isFound, onReact } = props
  const own = message.user.id === meId
  const [active, setActive] = useState(false)
  const [picking, setPicking] = useState(false)
  const row = useRef<HTMLLIElement>(null)

  const close = () => {
    setActive(false)
    setPicking(false)
  }

  // Sur écran tactile, toucher ailleurs referme les actions.
  useEffect(() => {
    if (!active && !picking) return
    const onPointerDown = (event: PointerEvent) => !row.current?.contains(event.target as Node) && close()
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && close()
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [active, picking])

  const act = (action: () => void) => () => {
    close()
    action()
  }

  const images = message.attachments.filter((file) => file.is_image)
  const voices = message.attachments.filter((file) => file.voice)
  const files = message.attachments.filter((file) => !file.is_image && !file.voice)

  return (
    <li
      ref={row}
      id={`message-${message.id}`}
      className={`group relative flex gap-2 rounded-xl ${own ? 'justify-end' : ''} ${isFirst ? 'mt-3' : 'mt-0.5'} ${isFound ? 'found' : ''}`}
    >
      {!own && isGroup && <span className="w-8 shrink-0 self-end">{isLast && <Avatar user={message.user} size={32} />}</span>}

      <div className={`flex max-w-[85%] min-w-0 flex-col md:max-w-[70%] ${own ? 'items-end' : 'items-start'}`}>
        {!own && isGroup && isFirst && <p className="mb-1 ml-1 text-sm font-semibold text-accent">{message.user.name}</p>}

        <div className="relative max-w-full">
          {message.deleted ? (
            <p className="rounded-2xl border border-line px-3.5 py-2 text-muted italic">Message supprimé</p>
          ) : (
            <div
              className={`overflow-hidden ${bubbleShape(own, isLast)}`}
              onClick={(event) => {
                const interactive = (event.target as Element).closest('a, button')
                if (!interactive && window.matchMedia('(hover: none)').matches) setActive((value) => !value)
              }}
            >
              {message.reply_to && <Quote reply={message.reply_to} own={own} onClick={() => props.onJump(message.reply_to!.id)} />}
              {images.length > 0 && <Images images={images} onOpen={props.onOpenImage} />}
              {voices.map((file) => (
                <VoicePlayer key={file.id} file={file} own={own} />
              ))}
              {files.map((file) => (
                <FileLink key={file.id} file={file} own={own} />
              ))}
              <div className={`px-3.5 pb-2 ${voices.length > 0 ? '-mt-4' : 'pt-2'}`}>
                {message.body && <Text body={message.body} />}
                <Meta own={own}>
                  {message.edited_at && <span>modifié</span>}
                  <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
                  {own && <Ticks status={delivery} />}
                </Meta>
              </div>
            </div>
          )}

          {!message.deleted && (
            <div
              className={`absolute -top-9 z-10 flex rounded-lg border border-line bg-surface p-0.5 text-ink shadow-md ${own ? 'right-1' : 'left-1'} ${
                active || picking
                  ? ''
                  : 'pointer-events-none opacity-0 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 touch:hidden'
              }`}
            >
              {picking ? (
                REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`Réagir avec ${emoji}`}
                    onClick={act(() => onReact(message, emoji))}
                    className="grid size-9 place-items-center rounded-md text-xl hover:bg-sunken"
                  >
                    {emoji}
                  </button>
                ))
              ) : (
                <>
                  {canAct && (
                    <>
                      <Action label="Réagir" onClick={() => setPicking(true)}>
                        <Icon icon={faFaceSmile} size={17} />
                      </Action>
                      <Action label="Répondre" onClick={act(() => props.onReply(message))}>
                        <Icon icon={faReply} size={16} />
                      </Action>
                    </>
                  )}
                  {message.body && (
                    <Action
                      label="Copier le texte"
                      onClick={act(() =>
                        navigator.clipboard?.writeText(message.body!).then(
                          () => notify('Texte copié'),
                          () => notify("Le texte n'a pas pu être copié."),
                        ),
                      )}
                    >
                      <Icon icon={faCopy} size={17} />
                    </Action>
                  )}
                  {own && canAct && voices.length === 0 && (
                    <Action label="Modifier" onClick={act(() => props.onEdit(message))}>
                      <Icon icon={faPen} size={17} />
                    </Action>
                  )}
                  {canDelete && (
                    <Action label="Supprimer" danger onClick={act(() => props.onDelete(message))}>
                      <Icon icon={faTrashCan} size={17} />
                    </Action>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {message.reactions.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1">
            {message.reactions.map(({ emoji, user_ids }) => {
              const mine = user_ids.includes(meId)
              const names = listNames(
                user_ids.map((id) => (id === meId ? 'toi' : firstName(members.find((member) => member.id === id) ?? { name: 'Ancien membre' }))),
              )
              return (
                <li key={emoji}>
                  <button
                    type="button"
                    aria-pressed={mine}
                    aria-label={`${emoji}, ${names}`}
                    title={names}
                    disabled={!canAct}
                    onClick={() => onReact(message, emoji)}
                    className={`flex min-h-7 items-center gap-1 rounded-full border px-2 text-sm font-medium ${mine ? 'border-accent bg-accent/15' : 'border-line bg-surface'}`}
                  >
                    {emoji} <span>{user_ids.length}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </li>
  )
}

/** Message pas encore confirmé par le serveur. */
export function OutgoingBubble({ item, me }: { item: OutgoingMessage; me: Account }) {
  return (
    <li className="mt-1 flex justify-end">
      <div className="flex max-w-[85%] flex-col items-end md:max-w-[70%]">
        <div className={`max-w-full overflow-hidden ${bubbleShape(true, true)} ${item.error ? '' : 'opacity-75'}`}>
          {item.reply_to && <Quote reply={item.reply_to} own />}
          <div className="px-3.5 py-2">
            {item.voice && (
              <p className="flex items-center gap-2 py-0.5">
                <Icon icon={faMicrophone} size={16} /> Message vocal, {formatDuration(item.voice.duration)}
              </p>
            )}
            {!item.voice &&
              item.files.map((file, index) => (
                <p key={index} className="flex items-center gap-2 py-0.5">
                  <Icon icon={faFileLines} size={17} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </p>
              ))}
            {item.body && <Text body={item.body} />}
            {!item.error && (
              <Meta own>
                <Icon icon={faClock} size={13} aria-hidden="true" /> Envoi…
              </Meta>
            )}
          </div>
        </div>
        {item.error && (
          <p role="alert" className="mt-1 text-right text-sm text-danger">
            {item.error}{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => retry(item, me)}>
              Réessayer
            </button>{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => discard(item.client_id)}>
              Abandonner
            </button>
          </p>
        )}
      </div>
    </li>
  )
}

const Action = ({ label, danger, onClick, children }: { label: string; danger?: boolean; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className={`grid size-9 place-items-center rounded-md hover:bg-sunken ${danger ? 'text-danger' : 'text-muted hover:text-ink'}`}
  >
    {children}
  </button>
)

const Meta = ({ own, children }: { own: boolean; children: ReactNode }) => (
  <p className={`mt-0.5 flex items-center justify-end gap-1.5 text-xs ${own ? 'text-own-muted' : 'text-muted'}`}>{children}</p>
)

function Quote({ reply, own, onClick }: { reply: ReplyPreview; own: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`mx-1.5 mt-1.5 block w-[calc(100%-0.75rem)] rounded-xl px-3 py-1.5 text-left text-sm ${own ? 'bg-accent/12' : 'bg-sunken'}`}
    >
      <span className="block font-semibold">{reply.user_name}</span>
      <span className={`line-clamp-2 break-words ${own ? 'text-own-muted' : 'text-muted'}`}>{replyText(reply)}</span>
    </button>
  )
}

function Images({ images, onOpen }: { images: Attachment[]; onOpen: (image: LightboxImage) => void }) {
  return (
    <div className={`grid gap-1 p-1 ${images.length > 1 ? 'grid-cols-2' : ''}`}>
      {images.map((image) => (
        <button
          key={image.id}
          type="button"
          onClick={() => onOpen(image)}
          aria-label={`Agrandir ${image.name}`}
          className="overflow-hidden rounded-xl"
        >
          <img
            src={image.url}
            alt={image.name}
            loading="lazy"
            width={image.width ?? undefined}
            height={image.height ?? undefined}
            className={images.length > 1 ? 'aspect-square w-full object-cover' : 'h-auto max-h-80 w-auto max-w-full object-contain'}
          />
        </button>
      ))}
    </div>
  )
}

function FileLink({ file, own }: { file: Attachment; own: boolean }) {
  return (
    <a
      href={file.url}
      download={file.name}
      className={`mx-1.5 mt-1.5 flex items-center gap-3 rounded-xl px-3 py-2.5 ${own ? 'bg-accent/12 hover:bg-accent/20' : 'bg-sunken hover:brightness-95'}`}
    >
      <Icon icon={faFileLines} size={24} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{file.name}</span>
        <span className={`text-sm ${own ? 'text-own-muted' : 'text-muted'}`}>{formatSize(file.size)}</span>
      </span>
    </a>
  )
}

/** Texte du message, avec les adresses web transformées en liens. */
function Text({ body }: { body: string }) {
  const parts = body.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]}'»])/g)
  return (
    <p className="leading-snug break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  )
}
