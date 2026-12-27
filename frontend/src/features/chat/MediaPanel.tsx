import { faFileLines, faImage } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import { useInfiniteQuery } from '@tanstack/react-query'
import { faArrowLeft, faMicrophone } from '@fortawesome/free-solid-svg-icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Button, EmptyState, IconButton } from '../../components/ui'
import { api } from '../../lib/api'
import { fileIcon } from '../../lib/fileIcon'
import { formatListDate, formatSize } from '../../lib/format'
import type { Conversation, MediaItem } from '../../lib/types'
import { Lightbox, type LightboxImage } from './Lightbox'
import { VoicePlayer } from './VoicePlayer'

const TABS = [
  { value: 'images', label: t('Photos'), icon: faImage, empty: t('Pas encore de photo ici') },
  { value: 'files', label: t('Fichiers'), icon: faFileLines, empty: t('Pas encore de fichier ici') },
  { value: 'voices', label: t('Vocaux'), icon: faMicrophone, empty: t('Pas encore de message vocal ici') },
] as const

type Page = { data: MediaItem[]; next_before: number | null }

/** Tout ce qui a été partagé dans la conversation, rangé par type. */
export function MediaPanel({ conversation, onBack }: { conversation: Conversation; onBack: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(TABS[0])
  const [image, setImage] = useState<LightboxImage | null>(null)
  const { data, isPending, isError, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
    queryKey: ['media', conversation.id, tab.value],
    queryFn: ({ pageParam }) => api.get<Page>(`/conversations/${conversation.id}/media?type=${tab.value}${pageParam ? `&before=${pageParam}` : ''}`),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next_before,
    staleTime: 0,
  })
  const items = data?.pages.flatMap((page) => page.data) ?? []

  return (
    <aside
      aria-label={t('Médias partagés')}
      className="fixed inset-0 z-30 flex flex-col border-l border-line bg-surface lg:static lg:w-[21rem] lg:shrink-0"
    >
      <header className="flex items-center gap-1 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <IconButton label={t('Revenir aux informations')} onClick={onBack} className="text-muted hover:bg-sunken">
          <Icon icon={faArrowLeft} />
        </IconButton>
        <h2 className="text-base">{t('Médias partagés')}</h2>
      </header>

      <div className="mx-4 grid grid-cols-3 gap-1 rounded-xl bg-sunken p-1" role="group" aria-label={t('Type de média')}>
        {TABS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={item === tab}
            onClick={() => setTab(item)}
            className={`flex min-h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold ${item === tab ? 'bg-surface text-ink shadow-sm' : 'text-muted'}`}
          >
            <Icon icon={item.icon} size={13} /> {item.label}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {isPending && <p className="py-6 text-center text-muted">{t('Un instant…')}</p>}
        {isError && <p className="py-6 text-center text-danger">{t("Les médias n'ont pas pu être chargés.")}</p>}
        {data && items.length === 0 && (
          <EmptyState icon={tab.icon} title={tab.empty}>
            {t('Tout ce que vous partagerez apparaîtra ici.')}
          </EmptyState>
        )}

        {tab.value === 'images' ? (
          <ul className="grid grid-cols-3 gap-1.5">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-label={t('Agrandir {0}, envoyée par {1}', item.name, item.user_name)}
                  onClick={() => setImage(item)}
                  className="block w-full overflow-hidden rounded-xl"
                >
                  <img src={item.url} alt="" loading="lazy" className="aspect-square w-full object-cover" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={item.id}>
                {item.voice ? (
                  <div className="rounded-2xl bg-sunken pb-2">
                    <VoicePlayer file={item} own={false} />
                  </div>
                ) : (
                  <a href={item.url} download={item.name} className="flex items-center gap-3 rounded-2xl bg-sunken px-3.5 py-3 hover:brightness-95">
                    <Icon icon={fileIcon(item)} size={24} className="text-accent" />
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{item.name}</span>
                      <span className="text-sm text-muted">{formatSize(item.size)}</span>
                    </span>
                  </a>
                )}
                <Link to={`/c/${conversation.id}?message=${item.message_id}`} className="mt-1 block px-1 text-xs text-muted hover:text-accent">
                  {item.user_name}, {formatListDate(item.created_at)}
                </Link>
              </li>
            ))}
          </ul>
        )}
        {hasNextPage && (
          <Button variant="quiet" className="mt-4 w-full" busy={isFetchingNextPage} onClick={() => fetchNextPage()}>
            {t('Voir plus')}
          </Button>
        )}
      </div>
      {image && <Lightbox image={image} onClose={() => setImage(null)} />}
    </aside>
  )
}
