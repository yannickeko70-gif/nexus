import { faBell, faEye, faUser, faMoon, faSun } from '@fortawesome/free-regular-svg-icons'
import { LOCALES, locale, setLocale, t } from '../../i18n'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faArrowLeft, faChevronRight, faCircleHalfStroke, faPalette, faRightFromBracket, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Icon } from '../../components/Icon'
import { Avatar, Button, Dialog, EmptyState, IconButton } from '../../components/ui'
import { logout, useMe } from '../../hooks/useAuth'
import type { Account } from '../../lib/types'
import { notifyError, setTheme, useUi, type Theme } from '../../stores/ui'
import { DeviceSettings } from './DeviceSettings'
import { PrivacySettings } from './PrivacySettings'
import { ProfileSettings } from './ProfileSettings'
import { SecuritySettings } from './SecuritySettings'

const THEMES: { value: Theme; label: string; icon: IconDefinition }[] = [
  { value: 'system', label: t('Automatique'), icon: faCircleHalfStroke },
  { value: 'light', label: t('Clair'), icon: faSun },
  { value: 'dark', label: t('Sombre'), icon: faMoon },
]

type Section = { id: string; label: string; summary: string; icon: IconDefinition; render: (me: Account) => ReactNode; guests?: boolean }

const SECTIONS: Section[] = [
  {
    id: 'profile',
    label: t('Profil'),
    summary: t('Ta photo, ton nom, ta bio'),
    icon: faUser,
    guests: true,
    render: (me) => <ProfileSettings me={me} />,
  },
  {
    id: 'notifications',
    label: t('Notifications'),
    summary: t('Être prévenu sur cet appareil'),
    icon: faBell,
    render: (me) => (
      <>
        <DeviceSettings publicKey={me.push_key} />
        {!me.push_key && (
          <EmptyState icon={faBell} title={t('Notifications indisponibles')}>
            {t('Elles ne sont pas encore activées sur ce serveur.')}
          </EmptyState>
        )}
      </>
    ),
  },
  {
    id: 'appearance',
    label: t('Apparence et langue'),
    summary: t('Thème clair ou sombre, français ou anglais'),
    icon: faPalette,
    guests: true,
    render: () => <Appearance />,
  },
  {
    id: 'privacy',
    label: t('Confidentialité'),
    summary: t('Ce que les autres voient de toi'),
    icon: faEye,
    render: (me) => <PrivacySettings me={me} />,
  },
  {
    id: 'security',
    label: t('Sécurité'),
    summary: t('Mot de passe, appareils et compte'),
    icon: faShieldHalved,
    render: (me) => <SecuritySettings me={me} />,
  },
]

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const me = useMe()
  const signOut = useMutation({ mutationFn: logout, onError: notifyError })
  // Sur téléphone, la liste des rubriques s'affiche d'abord ; sur ordinateur, elle reste à gauche.
  const [openId, setOpenId] = useState<string | null>(null)
  const sections = SECTIONS.filter((section) => section.guests || !me.is_guest)
  const section = sections.find((item) => item.id === openId) ?? sections[0]

  return (
    <Dialog title={t('Réglages')} onClose={onClose} wide>
      <div className="sm:grid sm:min-h-[28rem] sm:grid-cols-[13rem_1fr] sm:gap-8">
        <div className={`flex-col sm:sticky sm:top-0 sm:flex sm:h-[28rem] sm:self-start ${openId ? 'hidden' : 'flex'}`}>
          <div className="mb-4 flex items-center gap-3 sm:px-1">
            <Avatar user={me} size={44} />
            <span className="min-w-0">
              <span className="block truncate font-semibold">{me.name}</span>
              <span className="block truncate text-sm text-muted">@{me.username}</span>
            </span>
          </div>
          <nav aria-label={t('Rubriques des réglages')} className="space-y-0.5">
            {sections.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={item === section ? 'true' : undefined}
                onClick={() => setOpenId(item.id)}
                className={`flex min-h-13 w-full items-center gap-3 rounded-[10px] px-3 text-left hover:bg-sunken sm:min-h-10 ${item === section ? 'sm:bg-accent/10 sm:text-accent' : ''}`}
              >
                <Icon icon={item.icon} size={15} className={item === section ? 'text-accent' : 'text-accent sm:text-muted'} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{item.label}</span>
                  <span className="block truncate text-sm text-muted sm:hidden">{item.summary}</span>
                </span>
                <Icon icon={faChevronRight} size={13} className="text-muted sm:hidden" />
              </button>
            ))}
          </nav>
          <Button variant="danger" className="mt-6 w-full sm:mt-auto" busy={signOut.isPending} onClick={() => signOut.mutate()}>
            <Icon icon={faRightFromBracket} size={16} /> {me.is_guest ? t('Quitter la démo') : t('Se déconnecter')}
          </Button>
        </div>

        <section aria-label={section.label} className={`min-w-0 sm:block ${openId ? '' : 'hidden'}`}>
          <header className="mb-5 flex items-center gap-1">
            <IconButton label={t('Revenir aux rubriques')} onClick={() => setOpenId(null)} className="-ml-2 text-muted hover:bg-sunken sm:hidden">
              <Icon icon={faArrowLeft} />
            </IconButton>
            <h3 className="text-[17px] font-semibold tracking-tight">{section.label}</h3>
          </header>
          {section.render(me)}
        </section>
      </div>
    </Dialog>
  )
}

function Appearance() {
  const theme = useUi((state) => state.theme)
  return (
    <>
      <fieldset>
        <legend className="mb-3 text-muted">{t('Choisis ce qui repose le plus tes yeux. « Automatique » suit ton appareil.')}</legend>
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map(({ value, label, icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              className={`flex flex-col items-center gap-2 rounded-xl border px-2 py-4 text-sm font-medium ${theme === value ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:bg-sunken'}`}
            >
              <Icon icon={icon} size={20} />
              {label}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="mt-7">
        <legend className="mb-1 font-semibold">{t('Langue')}</legend>
        <p className="mb-3 text-sm text-muted">{t('La page se recharge pour changer de langue.')}</p>
        <div className="grid grid-cols-2 gap-2">
          {LOCALES.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              lang={value}
              aria-pressed={locale === value}
              onClick={() => setLocale(value)}
              className={`min-h-11 rounded-xl border px-3 font-medium ${locale === value ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted hover:bg-sunken'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </fieldset>
    </>
  )
}
