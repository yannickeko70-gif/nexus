import { t } from '../../i18n'
import { useMutation, useQuery } from '@tanstack/react-query'
import { faBell, faDownload } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { Button, Switch } from '../../components/ui'
import { queryClient } from '../../lib/cache'
import { install, useInstall } from '../../lib/install'
import { disablePush, enablePush, isInstalled, pushState } from '../../lib/push'
import { notifyError } from '../../stores/ui'

const HELP = {
  on: t('Tu es prévenu même quand Nexus est fermé.'),
  off: t('Active-les pour être prévenu même quand Nexus est fermé.'),
  denied: t('Elles sont bloquées. Autorise-les pour ce site dans les réglages de ton navigateur.'),
  'needs-install': t("Sur iPhone, ajoute d'abord Nexus à l'écran d'accueil : Partager, puis « Sur l'écran d'accueil »."),
  unsupported: t('Ce navigateur ne les permet pas.'),
}

const key = ['push-state']

/** Réglages propres à cet appareil : notifications et installation. */
export function DeviceSettings({ publicKey }: { publicKey: string | null }) {
  const prompt = useInstall((state) => state.prompt)
  const { data: state } = useQuery({ queryKey: key, queryFn: pushState, staleTime: 0 })
  const toggle = useMutation({
    mutationFn: async (on: boolean) => {
      if (on) await enablePush(publicKey!)
      else await disablePush()
    },
    onError: notifyError,
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  })

  if (!publicKey && !prompt) return null

  return (
    <section className="divide-y divide-line rounded-2xl border border-line">
      {publicKey && state && (
        <div className="flex items-center gap-3.5 px-4 py-3.5">
          <Icon icon={faBell} className="text-accent" />
          <div className="flex-1">
            <p className="font-semibold">{t('Notifications sur cet appareil')}</p>
            <p className="text-sm text-muted">{HELP[state]}</p>
          </div>
          {(state === 'on' || state === 'off') && (
            <Switch
              label={t('Notifications sur cet appareil')}
              checked={state === 'on'}
              disabled={toggle.isPending}
              onChange={(on) => toggle.mutate(on)}
            />
          )}
        </div>
      )}
      {prompt && !isInstalled() && (
        <div className="flex flex-wrap items-center gap-3.5 px-4 py-3.5">
          <Icon icon={faDownload} className="text-accent" />
          <div className="min-w-40 flex-1">
            <p className="font-semibold">{t('Installer Nexus')}</p>
            <p className="text-sm text-muted">{t('Avec son icône, comme une vraie appli.')}</p>
          </div>
          <Button variant="quiet" onClick={() => void install()}>
            {t('Installer')}
          </Button>
        </div>
      )}
    </section>
  )
}
