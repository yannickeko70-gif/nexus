import { faFaceSmile, faFileLines, faClock } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import { faBan, faEllipsis, faHourglassHalf, faMicrophone, faReply, faShare, faStar } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { useMessageGestures } from '../../hooks/useMessageGestures'
import { Avatar, Sheet, Ticks, type Delivery } from '../../components/ui'
import { fileIcon } from '../../lib/fileIcon'
import { firstName, formatDuration, formatExpiry, formatSize, formatTime, listNames, replyText } from '../../lib/format'
import { splitText } from '../../lib/text'
import type { Account, Attachment, Member, Message, ReplyPreview } from '../../lib/types'
import { discard, retry, type OutgoingMessage } from '../../stores/outbox'
import type { LightboxImage } from './Lightbox'
import { LinkCard } from './LinkCard'
import { MessageActions, ReactionRow, type MessageHandlers } from './MessageActions'
import { PollCard } from './PollCard'
import { VoicePlayer } from './VoicePlayer'

type Props = {
  message: Message
  meId: number
  members: Member[]
  isGroup: boolean
  canDelete: boolean
  isFirst: boolean
  isLast: boolean
  /** Heure et coches sous la bulle : une seule fois pour plusieurs messages d'affilée. */
  showMeta: boolean
  canAct: boolean
  delivery: Delivery
  isFound: boolean
  onJump: (id: number) => void
  onOpenImage: (image: LightboxImage) => void
  starred: boolean
  pinned: boolean
  canPin: boolean
} & MessageHandlers

const bubbleShape = (own: boolean, isLast: boolean) =>
  `rounded-[18px] ${isLast ? (own ? 'rounded-br-[5px]' : 'rounded-bl-[5px]') : ''} ${own ? 'own-bubble' : 'bg-bubble text-ink'}`

export function MessageBubble(props: Props) {
  const { message, meId, members, isGroup, canDelete, isFirst, isLast, showMeta, canAct, delivery, isFound, starred, pinned, canPin, onReact } = props
  const own = message.user.id === meId
  // Seul un message qui vient d'arriver s'anime, pas toute la discussion à l'ouverture.
  const [isFresh] = useState(() => Date.now() - Date.parse(message.created_at) < 4000)
  const [open, setOpen] = useState<'reactions' | 'menu' | 'sheet' | null>(null)
  // Le menu s'ouvre vers le haut quand la place manque en dessous.
  const [upward, setUpward] = useState(false)
  const row = useRef<HTMLLIElement>(null)

  const close = () => setOpen(null)

  // Souris et clavier : un clic ailleurs ou « Échap » referme le menu.
  useEffect(() => {
    if (open !== 'reactions' && open !== 'menu') return
    const onPointerDown = (event: PointerEvent) => !row.current?.contains(event.target as Node) && setOpen(null)
    const onKeyDown = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(null)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const { offset, ready, handlers } = useMessageGestures({
    onLongPress: () => setOpen('sheet'),
    onSlide: canAct ? () => props.onReply(message) : null,
  })

  const openMenu = (event: MouseEvent<HTMLButtonElement>) => {
    setUpward(event.currentTarget.getBoundingClientRect().bottom > window.innerHeight - 420)
    setOpen('menu')
  }

  const menu = { message, own, canAct, canDelete, starred, pinned, canPin, onClose: close } as const
  const { onReply, onEdit, onDelete, onForward, onPin } = props
  const actions = { onReply, onEdit, onDelete, onForward, onPin, onReact }

  // Une information propre à ce message : sa ligne s'affiche même au milieu d'une série.
  const flagged = starred || message.edited_at !== null || message.expires_at !== null
  const images = message.attachments.filter((file) => file.is_image)
  const voices = message.attachments.filter((file) => file.voice)
  const files = message.attachments.filter((file) => !file.is_image && !file.voice)

  return (
    <li
      ref={row}
      id={`message-${message.id}`}
      className={`group relative ${isFresh ? 'rise' : ''} ${open === 'menu' || open === 'reactions' ? 'z-20' : ''} flex gap-2 rounded-xl ${own ? 'justify-end' : ''} ${isFirst ? 'mt-3.5' : 'mt-0.5'} ${!showMeta && (flagged || message.reactions.length > 0) ? 'mb-2' : ''} ${isFound ? 'found' : ''}`}
    >
      {!own && isGroup && <span className="w-8 shrink-0">{isFirst && <Avatar user={message.user} size={32} />}</span>}

      <div className={`flex max-w-[85%] min-w-0 flex-col md:max-w-[70%] ${own ? 'items-end' : 'items-start'}`}>
        {!own && isGroup && isFirst && <p className="mb-1 ml-1 text-[13px] leading-tight font-semibold">{message.user.name}</p>}

        <div
          className={`relative max-w-full ${offset === 0 ? 'transition-transform duration-200' : ''}`}
          style={offset > 0 ? { transform: `translateX(${offset}px)` } : undefined}
        >
          {offset > 0 && (
            <span
              className={`absolute top-1/2 -left-11 grid size-8 -translate-y-1/2 place-items-center rounded-full transition-colors ${ready ? 'bg-brand text-white' : 'bg-sunken text-muted'}`}
              style={{ opacity: Math.min(1, offset / 40) }}
            >
              <Icon icon={faReply} size={14} />
            </span>
          )}
          {message.deleted ? (
            <p className="flex items-center gap-2 rounded-[18px] border border-line bg-surface px-3.5 py-2 text-muted">
              <Icon icon={faBan} size={13} /> {t('Message supprimé')}
            </p>
          ) : (
            <div
              className={`pressable overflow-hidden ${bubbleShape(own, isLast)}`}
              {...handlers}
              onContextMenu={(event) => window.matchMedia('(hover: none)').matches && event.preventDefault()}
            >
              {message.forwarded && (
                <p className={`flex items-center gap-1.5 px-3.5 pt-2 text-xs ${own ? 'text-own-muted' : 'text-muted'}`}>
                  <Icon icon={faShare} size={11} /> {t('Transféré')}
                </p>
              )}
              {message.reply_to && <Quote reply={message.reply_to} own={own} onClick={() => props.onJump(message.reply_to!.id)} />}
              {images.length > 0 && <Images images={images} onOpen={props.onOpenImage} />}
              {voices.map((file) => (
                <VoicePlayer key={file.id} file={file} own={own} />
              ))}
              {files.map((file) => (
                <FileLink key={file.id} file={file} own={own} />
              ))}
              {message.link_preview && <LinkCard preview={message.link_preview} own={own} />}
              {message.body && (
                <div className="px-3.5 py-2">
                  {message.poll ? (
                    <PollCard message={message} poll={message.poll} members={members} meId={meId} own={own} canAct={canAct} />
                  ) : (
                    <Text body={message.body} mentions={message.mentions} members={members} meId={meId} />
                  )}
                </div>
              )}
            </div>
          )}

          {!message.deleted && (
            <div
              className={`absolute -top-8 z-10 flex rounded-[10px] border border-line bg-surface p-0.5 text-ink shadow-sm touch:hidden ${own ? 'right-1' : 'left-1'} ${
                open
                  ? ''
                  : 'pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 group-has-[:focus-visible]:pointer-events-auto group-has-[:focus-visible]:opacity-100'
              }`}
            >
              {open === 'reactions' ? (
                <ReactionRow
                  onPick={(emoji) => {
                    close()
                    onReact(message, emoji)
                  }}
                />
              ) : (
                <>
                  {canAct && (
                    <>
                      <Action label={t('Réagir')} onClick={() => setOpen('reactions')}>
                        <Icon icon={faFaceSmile} size={17} />
                      </Action>
                      <Action label={t('Répondre')} onClick={() => onReply(message)}>
                        <Icon icon={faReply} size={16} />
                      </Action>
                    </>
                  )}
                  <Action label={t("Plus d'actions")} expanded={open === 'menu'} onClick={open === 'menu' ? close : openMenu}>
                    <Icon icon={faEllipsis} size={17} />
                  </Action>
                </>
              )}
              {open === 'menu' && (
                <div
                  className={`pop absolute z-30 w-72 rounded-xl border border-line bg-surface p-1.5 shadow-xl ${own ? 'right-0' : 'left-0'} ${upward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'}`}
                >
                  <MessageActions {...menu} {...actions} />
                </div>
              )}
            </div>
          )}
        </div>

        {open === 'sheet' && (
          <Sheet label={t('Actions sur le message')} onClose={close}>
            <MessageActions {...menu} {...actions} large />
          </Sheet>
        )}

        {!message.deleted && (showMeta || flagged) && (
          <Meta own={own}>
            {message.expires_at && <Icon icon={faHourglassHalf} size={10} label={t('Disparaît le {0}', formatExpiry(message.expires_at))} />}
            {starred && <Icon icon={faStar} size={11} label={t('Important')} className="text-coral" />}
            {message.edited_at && <span>{t('modifié')}</span>}
            <time dateTime={message.created_at}>{formatTime(message.created_at)}</time>
            {own && <Ticks status={delivery} />}
          </Meta>
        )}

        {message.reactions.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1">
            {message.reactions.map(({ emoji, user_ids }) => {
              const mine = user_ids.includes(meId)
              const names = listNames(
                user_ids.map((id) =>
                  id === meId ? t('Toi') : firstName(members.find((member) => member.id === id) ?? { name: t('Ancien membre') }),
                ),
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
                    className={`flex min-h-7 items-center gap-1 rounded-full border px-2 text-sm font-medium ${mine ? 'border-accent/50 bg-accent/10' : 'border-line bg-surface'}`}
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
                <Icon icon={faMicrophone} size={16} /> {t('Message vocal,')} {formatDuration(item.voice.duration)}
              </p>
            )}
            {!item.voice &&
              item.files.map((file, index) => (
                <p key={index} className="flex items-center gap-2 py-0.5">
                  <Icon icon={faFileLines} size={17} className="shrink-0" />
                  <span className="truncate">{file.name}</span>
                </p>
              ))}
            {item.body && <Text body={item.body} />}
          </div>
        </div>
        {!item.error && (
          <Meta own>
            <Icon icon={faClock} size={12} /> {t('Envoi…')}
          </Meta>
        )}
        {item.error && (
          <p role="alert" className="mt-1 text-right text-sm text-danger">
            {item.error}{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => retry(item, me)}>
              {t('Réessayer')}
            </button>{' '}
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => discard(item.client_id)}>
              {t('Abandonner')}
            </button>
          </p>
        )}
      </div>
    </li>
  )
}

type ActionProps = { label: string; expanded?: boolean; onClick: (event: MouseEvent<HTMLButtonElement>) => void; children: ReactNode }

const Action = ({ label, expanded, onClick, children }: ActionProps) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    aria-expanded={expanded}
    onClick={onClick}
    className="grid size-8 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-ink"
  >
    {children}
  </button>
)

const Meta = ({ own, children }: { own: boolean; children: ReactNode }) => (
  <p className={`mx-1 mt-1 flex items-center gap-1.5 text-xs leading-4 text-muted ${own ? 'justify-end' : ''}`}>{children}</p>
)

function Quote({ reply, own, onClick }: { reply: ReplyPreview; own: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`mx-1.5 mt-1.5 block w-[calc(100%-0.75rem)] rounded-xl px-3 py-1.5 text-left text-sm ${own ? 'bg-white/15' : 'bg-ink/6'}`}
    >
      <span className="block font-semibold">{reply.user_name}</span>
      <span className={`line-clamp-2 break-words ${own ? 'text-own-muted' : 'text-muted'}`}>{replyText(reply)}</span>
    </button>
  )
}

function Images({ images, onOpen }: { images: Attachment[]; onOpen: (image: LightboxImage) => void }) {
  return (
    <div className={`grid gap-0.5 ${images.length > 1 ? 'grid-cols-2' : ''}`}>
      {images.map((image) => (
        <button key={image.id} type="button" onClick={() => onOpen(image)} aria-label={t('Agrandir {0}', image.name)} className="overflow-hidden">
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
      className={`mx-1.5 mt-1.5 flex items-center gap-3 rounded-xl px-3 py-2.5 ${own ? 'bg-white/15 hover:bg-white/20' : 'bg-surface hover:bg-surface/60'}`}
    >
      <Icon icon={fileIcon(file)} size={20} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{file.name}</span>
        <span className={`text-sm ${own ? 'text-own-muted' : 'text-muted'}`}>{formatSize(file.size)}</span>
      </span>
    </a>
  )
}

type TextProps = { body: string; mentions?: Message['mentions']; members?: Member[]; meId?: number }

/** Texte du message, avec ses liens et ses mentions. */
function Text({ body, mentions = [], members = [], meId }: TextProps) {
  return (
    <p className="leading-snug break-words whitespace-pre-wrap [overflow-wrap:anywhere]">
      {splitText(body, mentions).map((part, index) => {
        if (part.type === 'text') return part.text
        if (part.type === 'link') {
          return (
            <a key={index} href={part.text} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              {part.text}
            </a>
          )
        }
        return (
          <span
            key={index}
            title={members.find((member) => member.id === part.userId)?.name}
            className={`rounded-md px-1 py-px font-semibold ${part.userId === meId ? 'bg-coral text-coral-ink' : 'bg-accent/15 text-accent'}`}
          >
            {part.text}
          </span>
        )
      })}
    </p>
  )
}
