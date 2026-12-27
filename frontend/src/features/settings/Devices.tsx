import { t } from '../../i18n'
import { faDesktop, faMobileScreen, faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Button, Confirm, IconButton } from '../../components/ui'
import { api } from '../../lib/api'
import { queryClient } from '../../lib/cache'
import { relativeDay, formatTime } from '../../lib/format'
import type { Device } from '../../lib/types'
import { notify, notifyError } from '../../stores/ui'

const KEY = ['devices']

const nameOf = ({ browser, system }: Device) => (browser && system ? t('{0} sur {1}', browser, system) : (system ?? browser ?? t('Appareil inconnu')))

const lastActive = (iso: string) =>
  Date.now() - Date.parse(iso) < 5 * 60_000 ? t('Actif maintenant') : t('Actif : {0} à {1}', relativeDay(iso), formatTime(iso))

/** Où ce compte est ouvert. */
export function Devices() {
  const { data, isPending, isError } = useQuery({ queryKey: KEY, queryFn: () => api.get<Device[]>('/user/devices'), staleTime: 0 })
  const [target, setTarget] = useState<Device | 'others' | null>(null)
  const revoke = useMutation({
    mutationFn: (device: Device | 'others') => api.delete<void>(device === 'others' ? '/user/devices' : `/user/devices/${device.id}`),
    onSuccess: (_, device) => {
      void queryClient.invalidateQueries({ queryKey: KEY })
      notify(device === 'others' ? t('Les autres appareils sont déconnectés') : t('Appareil déconnecté'), 'success')
    },
    onError: notifyError,
  })

  return (
    <section>
      <h4 className="font-semibold">{t('Appareils connectés')}</h4>
      <p className="mt-1 mb-3 text-sm text-muted">{t('Un appareil que tu ne reconnais pas ? Déconnecte-le, puis change ton mot de passe.')}</p>
      {isPending && <p className="py-3 text-muted">{t('Un instant…')}</p>}
      {isError && <p className="py-3 text-danger">{t("La liste n'a pas pu être chargée.")}</p>}
      {data && (
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {data.map((device) => (
            <li key={device.id} className="flex min-h-16 items-center gap-3.5 py-2 pr-2 pl-4">
              <Icon icon={device.mobile ? faMobileScreen : faDesktop} size={19} className="text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{nameOf(device)}</span>
                <span className="block text-sm text-muted">{device.current ? t('Cet appareil') : lastActive(device.last_active_at)}</span>
              </span>
              {!device.current && (
                <IconButton label={t('Déconnecter {0}', nameOf(device))} onClick={() => setTarget(device)} className="text-danger hover:bg-danger/10">
                  <Icon icon={faRightFromBracket} size={17} />
                </IconButton>
              )}
            </li>
          ))}
        </ul>
      )}
      {data && data.length > 2 && (
        <Button variant="quiet" className="mt-3" busy={revoke.isPending} onClick={() => setTarget('others')}>
          <Icon icon={faRightFromBracket} size={15} /> {t('Déconnecter tous les autres')}
        </Button>
      )}
      {target && (
        <Confirm
          title={target === 'others' ? t('Déconnecter tous les autres appareils ?') : t('Déconnecter {0} ?', nameOf(target))}
          text={t("Il faudra ton mot de passe pour s'y reconnecter. Les notifications y sont coupées aussi.")}
          action={t('Déconnecter')}
          onConfirm={() => revoke.mutate(target)}
          onClose={() => setTarget(null)}
        />
      )}
    </section>
  )
}
