import { t } from '../../i18n'
import { systemText } from '../../i18n/system'
import { faArrowDown, faCircleInfo, faHandPeace, faMicrophone } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button, EmptyState } from '../../components/ui'
import { useStars } from '../../hooks/useStars'
import { useMessages } from '../../hooks/useChat'
import { api } from '../../lib/api'
import { markRead } from '../../lib/cache'
import { deliveryOf, firstName, formatDay, listNames } from '../../lib/format'
import type { Account, Conversation, Message } from '../../lib/types'
import { clearNotifications } from '../../lib/push'
import { useOutbox } from '../../stores/outbox'
import { usePresence } from '../../stores/presence'
import { notify, notifyError } from '../../stores/ui'
import { Lightbox, type LightboxImage } from './Lightbox'
import type { MessageHandlers } from './MessageActions'
import { MessageBubble, OutgoingBubble } from './MessageBubble'

type Props = {
  conversation: Conversation
  me: Account
  /** Message à montrer, venu de la recherche. « key » change à chaque clic. */
  jump: { id: number; key: string } | null
  isAdmin: boolean
} & MessageHandlers

const GROUP_GAP = 5 * 60_000

const sameDay = (a: Message, b: Message) => new Date(a.created_at).toDateString() === new Date(b.created_at).toDateString()

const follows = (previous: Message | undefined, message: Message) =>
  previous !== undefined &&
  previous.type === 'text' &&
  message.type === 'text' &&
  previous.user.id === message.user.id &&
  sameDay(previous, message) &&
  Date.parse(message.created_at) - Date.parse(previous.created_at) < GROUP_GAP

export function MessageList({ conversation, me: account, jump, isAdmin, ...actions }: Props) {
  const meId = account.id
  const { data: stars } = useStars()
  const starredIds = useMemo(() => new Set(stars?.map((message) => message.id)), [stars])
  const { data, isPending, isError, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useMessages(conversation.id)
  const messages = useMemo(() => data?.pages.flatMap((page) => page.data).reverse() ?? [], [data])

  const allOutgoing = useOutbox((state) => state.items)
  const outgoing = useMemo(() => {
    const received = new Set(messages.map((message) => message.client_id))
    return allOutgoing.filter((item) => item.conversation_id === conversation.id && !received.has(item.client_id))
  }, [allOutgoing, messages, conversation.id])

  const me = conversation.members.find((member) => member.id === meId)
  // Repère « Nouveaux messages » : fixé à l'ouverture, il ne bouge plus ensuite.
  const [readAtOpening] = useState(conversation.unread_count > 0 ? (me?.last_read_message_id ?? 0) : null)
  const firstUnreadId =
    readAtOpening === null
      ? undefined
      : messages.find((message) => message.id > readAtOpening && message.user.id !== meId && message.type === 'text')?.id

  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const atBottomRef = useRef(true)
  const [atBottom, setAtBottom] = useState(true)
  const positioned = useRef(false)
  const heightBeforeLoad = useRef<number | null>(null)
  const [image, setImage] = useState<LightboxImage | null>(null)
  const [foundId, setFoundId] = useState<number | null>(null)

  const scrollToBottom = useCallback((smooth = false) => {
    const element = scroller.current
    element?.scrollTo({ top: element.scrollHeight, behavior: smooth ? 'smooth' : 'instant' })
  }, [])

  const onScroll = () => {
    const element = scroller.current
    if (!element) return
    const isAtBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 60
    atBottomRef.current = isAtBottom
    setAtBottom(isAtBottom)
  }

  const loadOlder = useCallback(async () => {
    heightBeforeLoad.current = scroller.current?.scrollHeight ?? null
    return fetchNextPage()
  }, [fetchNextPage])

  // Position de départ : au premier message non lu, sinon tout en bas.
  useLayoutEffect(() => {
    if (positioned.current || !data) return
    positioned.current = true
    const divider = document.getElementById('nouveaux-messages')
    if (divider) divider.scrollIntoView({ block: 'center' })
    else scrollToBottom()
    onScroll()
  }, [data, scrollToBottom])

  // Messages plus anciens ajoutés en haut : on garde la même ligne sous les yeux.
  const pageCount = data?.pages.length ?? 0
  useLayoutEffect(() => {
    const element = scroller.current
    if (element && heightBeforeLoad.current !== null && pageCount > 1) {
      element.scrollTop += element.scrollHeight - heightBeforeLoad.current
    }
    heightBeforeLoad.current = null
  }, [pageCount])

  // Reste en bas quand le contenu ou la fenêtre change de taille (nouveau message, clavier mobile…).
  useEffect(() => {
    const observer = new ResizeObserver(() => atBottomRef.current && positioned.current && scrollToBottom())
    if (content.current) observer.observe(content.current)
    if (scroller.current) observer.observe(scroller.current)
    return () => observer.disconnect()
  }, [scrollToBottom])

  // On revient en bas quand on envoie un message, même après avoir remonté la discussion.
  const lastOutgoing = outgoing.at(-1)?.client_id
  useEffect(() => {
    if (lastOutgoing) scrollToBottom()
  }, [lastOutgoing, scrollToBottom])

  const sentinel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!sentinel.current || !hasNextPage || isFetchingNextPage) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && void loadOlder(), {
      root: scroller.current,
      rootMargin: '300px 0px 0px',
    })
    observer.observe(sentinel.current)
    return () => observer.disconnect()
  }, [hasNextPage, isFetchingNextPage, loadOlder])

  // « Lu » seulement si la personne voit vraiment le dernier message.
  const [focused, setFocused] = useState(document.hasFocus())
  useEffect(() => {
    const update = () => setFocused(document.hasFocus())
    window.addEventListener('focus', update)
    window.addEventListener('blur', update)
    return () => {
      window.removeEventListener('focus', update)
      window.removeEventListener('blur', update)
    }
  }, [])

  const lastId = messages.at(-1)?.id
  const myLastRead = me?.last_read_message_id ?? 0
  useEffect(() => {
    if (!lastId || lastId <= myLastRead || !focused || !atBottom) return
    markRead(conversation.id, meId, lastId, meId)
    void clearNotifications(conversation.id)
    api.post(`/conversations/${conversation.id}/read`, { message_id: lastId }).catch(() => {
      // Sans gravité : la lecture sera signalée au prochain message.
    })
  }, [conversation.id, meId, lastId, myLastRead, focused, atBottom])

  // Aller à un message cité : on charge les pages précédentes jusqu'à le trouver.
  const [target, setTarget] = useState<number | null>(null)
  useEffect(() => {
    if (target === null || isFetchingNextPage) return
    const element = document.getElementById(`message-${target}`)

    if (!element && hasNextPage) {
      void loadOlder().then((result) => {
        if (!result.isError) return
        setTarget(null)
        notifyError(result.error)
      })
      return
    }

    // Voulu : la recherche se termine ici, une fois la page affichée.
    // oxlint-disable-next-line react/set-state-in-effect
    setTarget(null)
    if (!element) return notify(t('Ce message est introuvable.'))
    element.scrollIntoView({ block: 'center' })
    setFoundId(target)
  }, [target, data, hasNextPage, isFetchingNextPage, loadOlder])

  useEffect(() => {
    if (foundId === null) return
    const timer = setTimeout(() => setFoundId(null), 1700)
    return () => clearTimeout(timer)
  }, [foundId])

  const jumpTo = useCallback((id: number) => {
    // On quitte le bas : le suivi automatique ne doit pas nous y ramener pendant le chargement.
    atBottomRef.current = false
    setTarget(id)
  }, [])

  const jumpId = jump?.id
  const jumpKey = jump?.key
  const ready = data !== undefined
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    if (jumpId && ready) jumpTo(jumpId)
  }, [jumpId, jumpKey, ready, jumpTo])

  const others = conversation.members.filter((member) => member.id !== meId)
  const lastOwn = messages.findLast((message) => message.user.id === meId && message.type === 'text' && !message.deleted)
  const seenBy = lastOwn ? others.filter((member) => (member.last_read_message_id ?? 0) >= lastOwn.id) : []

  return (
    <div className="wallpaper relative min-h-0 flex-1" data-wallpaper={conversation.wallpaper}>
      <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto overscroll-contain [overflow-anchor:none]" tabIndex={-1}>
        <div ref={content} className="mx-auto flex min-h-full max-w-[56rem] flex-col justify-end px-3 py-4 md:px-7">
          {hasNextPage && <div ref={sentinel} />}
          {isFetchingNextPage && <p className="py-3 text-center text-sm text-muted">{t('Chargement des messages précédents…')}</p>}
          {isPending && <LoadingMessages />}
          {isError && messages.length === 0 && (
            <div className="my-auto space-y-3 text-center">
              <p>{t("Les messages n'ont pas pu être chargés.")}</p>
              <Button variant="quiet" onClick={() => refetch()}>
                {t('Réessayer')}
              </Button>
            </div>
          )}
          {data && messages.length === 0 && outgoing.length === 0 && (
            <div className="my-auto">
              <EmptyState icon={faHandPeace} title={t("C'est le début de votre conversation")}>
                {t('Lance-toi, un simple « salut » suffit.')}
              </EmptyState>
            </div>
          )}

          <ol role="log" aria-label={t('Messages')}>
            {messages.map((message, index) => {
              const previous = messages[index - 1]
              const startsDay = !previous || !sameDay(previous, message)
              const isUnreadStart = message.id === firstUnreadId
              return (
                <Fragment key={message.id}>
                  {startsDay && (
                    <li className="my-5 text-center text-[13px] font-medium text-muted">
                      <span className="rounded-full bg-surface px-3 py-1">{formatDay(message.created_at)}</span>
                    </li>
                  )}
                  {isUnreadStart && (
                    <li id="nouveaux-messages" className="my-5 flex items-center gap-3 text-[13px] font-semibold">
                      <span className="h-px flex-1 bg-coral" />
                      {t('Nouveaux messages')}
                      <span className="h-px flex-1 bg-coral" />
                    </li>
                  )}
                  {message.type === 'system' ? (
                    <li className="my-3 flex items-center justify-center gap-2 text-center text-[13px] text-muted">
                      <Icon icon={faCircleInfo} size={12} /> {systemText(message.body)}
                    </li>
                  ) : (
                    <MessageBubble
                      message={message}
                      meId={meId}
                      members={conversation.members}
                      isGroup={conversation.type === 'group'}
                      canDelete={message.user.id === meId || (isAdmin && conversation.type === 'group')}
                      isFirst={isUnreadStart || !follows(previous, message)}
                      isLast={!messages[index + 1] || !follows(message, messages[index + 1])}
                      showMeta={
                        !messages[index + 1] ||
                        !follows(message, messages[index + 1]) ||
                        deliveryOf(message, conversation, meId) !== deliveryOf(messages[index + 1], conversation, meId)
                      }
                      canAct={conversation.write_block === null}
                      delivery={deliveryOf(message, conversation, meId)}
                      pinned={conversation.pinned_message?.id === message.id}
                      canPin={conversation.write_block === null && (isAdmin || conversation.type === 'direct')}
                      starred={starredIds.has(message.id)}
                      isFound={foundId === message.id}
                      onJump={jumpTo}
                      onOpenImage={setImage}
                      {...actions}
                    />
                  )}
                </Fragment>
              )
            })}
            {outgoing.map((item) => (
              <OutgoingBubble key={item.client_id} item={item} me={account} />
            ))}
          </ol>

          {conversation.type === 'group' && lastOwn && lastOwn.id === lastId && seenBy.length > 0 && outgoing.length === 0 && (
            <p className="mt-1 text-right text-xs text-muted">{t('Vu par {0}', listNames(seenBy.map(firstName)))}</p>
          )}
          <TypingIndicator conversation={conversation} />
        </div>
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={() => scrollToBottom(true)}
          className="absolute right-5 bottom-4 flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 font-semibold shadow-md hover:bg-sunken"
        >
          {conversation.unread_count > 0 && <span className="rounded-full bg-coral px-2 text-sm text-coral-ink">{conversation.unread_count}</span>}
          <Icon icon={faArrowDown} size={15} />
          <span className="sr-only">{t('Aller aux derniers messages')}</span>
        </button>
      )}

      {image && <Lightbox image={image} onClose={() => setImage(null)} />}
    </div>
  )
}

const LoadingMessages = () => (
  <div role="status" aria-label={t('Chargement des messages…')} className="space-y-4 pb-6">
    {['w-56', 'w-40 ml-auto', 'w-72', 'w-48 ml-auto', 'w-64 ml-auto'].map((shape) => (
      <span key={shape} className={`skeleton block h-11 !rounded-2xl ${shape}`} />
    ))}
  </div>
)

function TypingIndicator({ conversation }: { conversation: Conversation }) {
  const typing = usePresence((state) => state.typing[conversation.id])
  // Le signal vient du navigateur de l'autre : on ne montre que de vrais membres.
  const people = conversation.members.filter((member) => typing?.[member.id])
  const recording = people.length > 0 && people.every((member) => typing[member.id] === 'voice')
  const several = people.length > 1
  const sentence = recording
    ? several
      ? t('{0} enregistrent un vocal…')
      : t('{0} enregistre un vocal…')
    : several
      ? t('{0} écrivent…')
      : t('{0} écrit…')

  return (
    <div className="h-6 pt-1.5 text-sm text-muted" aria-live="polite">
      {people.length > 0 && (
        <span className="flex items-center gap-2">
          {recording ? (
            <Icon icon={faMicrophone} size={14} className="recording text-coral" />
          ) : (
            <span className="flex gap-1" aria-hidden="true">
              {[0, 1, 2].map((dot) => (
                <span key={dot} className="typing-dot size-1.5 rounded-full bg-accent" style={{ animationDelay: `${dot * 0.15}s` }} />
              ))}
            </span>
          )}
          {t(sentence, listNames(people.map(firstName)))}
        </span>
      )}
    </div>
  )
}
