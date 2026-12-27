import type { LinkPreview } from '../../lib/types'

export const LinkCard = ({ preview, own }: { preview: LinkPreview; own: boolean }) => (
  <a
    href={preview.url}
    target="_blank"
    rel="noopener noreferrer"
    className={`mx-1.5 mt-1.5 block w-80 max-w-[calc(100%-0.75rem)] overflow-hidden rounded-xl ${own ? 'bg-accent/12 hover:bg-accent/20' : 'bg-sunken hover:brightness-95'}`}
  >
    {preview.image_url && <img src={preview.image_url} alt="" className="aspect-[1.9] w-full object-cover" />}
    <span className="block px-3 py-2.5">
      <span className={`block truncate text-xs ${own ? 'text-own-muted' : 'text-muted'}`}>{preview.site}</span>
      <span className="line-clamp-2 leading-snug font-semibold break-words">{preview.title}</span>
      {preview.description && (
        <span className={`mt-0.5 line-clamp-2 text-sm leading-snug break-words ${own ? 'text-own-muted' : 'text-muted'}`}>{preview.description}</span>
      )}
    </span>
  </a>
)
