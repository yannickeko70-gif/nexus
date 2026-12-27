import { t } from '../../i18n'
import { faBell, faMobileScreen, faXmark } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { IconButton } from '../../components/ui'
import { enablePush, pushState, type PushState } from '../../lib/push'
import { notify, notifyError } from '../../stores/ui'

const DISMISSED = 'nexus-notifications-plus-tard'

const wasDismissed = () => {
  try {
    return localStorage.getItem(DISMISSED) === '1'
  } catch {
    return false
  }
}

/** Invitation à activer les notifications. Elle disparaît une fois la réponse donnée. */
export function NotificationBanner({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<PushState | null>(null)
  const [hidden, setHidden] = useState(wasDismissed)

  useEffect(() => {
    pushState().then(setState, () => {})
  }, [])

  if (hidden || (state !== 'off' && state !== 'needs-install')) return null

  const dismiss = () => {
    setHidden(true)
    try {
      localStorage.setItem(DISMISSED, '1')
    } catch {
      // Stockage bloqué : l'invitation reviendra à la prochaine visite.
    }
  }

  const activate = async () => {
    try {
      const next = await enablePush(publicKey)
      setState(next)
      if (next === 'on') notify(t('Notifications activées'), 'success')
    } catch (error) {
      notifyError(error)
    }
  }

  return (
    <div className="mx-4 mb-3 flex items-start gap-3 rounded-[10px] bg-sunken md:mr-2.5 py-3 pr-1.5 pl-3.5">
      <Icon icon={state === 'off' ? faBell : faMobileScreen} size={15} className="mt-0.5 text-accent" />
      <div className="min-w-0 flex-1 text-sm">
        {state === 'off' ? (
          <>
            <p className="font-medium">{t('Reçois tes messages même quand Nexus est fermé.')}</p>
            <button type="button" onClick={activate} className="mt-1 py-1 font-bold text-accent hover:underline">
              {t('Activer les notifications')}
            </button>
          </>
        ) : (
          <p>
            <strong className="font-semibold">{t('Pour être prévenu sur ton iPhone :')}</strong>{' '}
            {t("touche Partager, puis « Sur l'écran d'accueil », et ouvre Nexus depuis son icône.")}
          </p>
        )}
      </div>
      <IconButton label={t('Plus tard')} onClick={dismiss} className="-mt-1.5 text-muted">
        <Icon icon={faXmark} size={16} />
      </IconButton>
    </div>
  )
}
