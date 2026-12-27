import { t } from '../i18n'
import { faCopy, faShareNodes } from '@fortawesome/free-solid-svg-icons'
import { useMemo } from 'react'
import { renderSVG } from 'uqr'
import { notify } from '../stores/ui'
import { Icon } from './Icon'
import { Button } from './ui'

/** QR code à faire scanner, et lien à copier ou à envoyer. */
export function ShareLink({ url, title }: { url: string; title: string }) {
  const code = useMemo(() => `data:image/svg+xml,${encodeURIComponent(renderSVG(url, { ecc: 'M', border: 0, blackColor: '#12142b' }))}`, [url])

  const copy = () =>
    navigator.clipboard?.writeText(url).then(
      () => notify(t('Lien copié'), 'success'),
      () => notify(t("Le lien n'a pas pu être copié."), 'error'),
    )
  const share = () =>
    navigator.share({ title, url }).catch(() => {
      // La personne a refermé le partage.
    })

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Toujours sombre sur blanc : beaucoup d'appareils photo ne lisent pas un QR code inversé. */}
      <img src={code} alt={t('QR code : {0}', title)} className="size-52 rounded-2xl border border-line bg-white p-4" />
      <p className="w-full rounded-xl bg-sunken px-3.5 py-2.5 text-center text-sm break-all select-all">{url}</p>
      <div className="flex w-full gap-2">
        <Button variant="quiet" className="flex-1" onClick={copy}>
          <Icon icon={faCopy} size={15} /> {t('Copier le lien')}
        </Button>
        {'share' in navigator && (
          <Button className="flex-1" onClick={share}>
            <Icon icon={faShareNodes} size={15} /> {t('Partager')}
          </Button>
        )}
      </div>
    </div>
  )
}
