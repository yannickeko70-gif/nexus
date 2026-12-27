import { t } from '../../i18n'
import { faDownload, faXmark } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useEffect, useRef } from 'react'
import { IconButton } from '../../components/ui'

export type LightboxImage = { url: string; name: string }

export function Lightbox({ image, onClose }: { image: LightboxImage; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-label={image.name}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-[#06140d] text-white"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 px-4 py-2">
          <p className="min-w-0 flex-1 truncate">{image.name}</p>
          <a
            href={`${image.url}?download=1`}
            download={image.name}
            aria-label={t('Télécharger')}
            title={t('Télécharger')}
            className="grid size-10 place-items-center rounded-lg hover:bg-white/15"
          >
            <Icon icon={faDownload} size={20} />
          </a>
          <IconButton label={t('Fermer')} onClick={onClose} className="hover:bg-white/15">
            <Icon icon={faXmark} size={22} />
          </IconButton>
        </header>
        <div className="grid min-h-0 flex-1 place-items-center p-4" onClick={(event) => event.target === event.currentTarget && onClose()}>
          <img src={image.url} alt={image.name} className="max-h-full max-w-full object-contain" />
        </div>
      </div>
    </dialog>
  )
}
