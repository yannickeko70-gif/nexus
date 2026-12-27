import { t } from '../../i18n'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faComments, faGear, faMoon, faPenToSquare, faSun } from '@fortawesome/free-solid-svg-icons'
import { Link } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Avatar, Logo } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { openDialog, setTheme, useUi } from '../../stores/ui'

/** Barre de navigation, à partir de la tablette. Sur téléphone, ces actions sont en haut de la liste. */
export function Rail() {
  const me = useMe()
  // Lu pour que l'icône suive le thème choisi.
  useUi((state) => state.theme)
  const dark = document.documentElement.dataset.theme === 'dark'

  return (
    <nav aria-label={t('Navigation')} className="hidden w-[4.5rem] shrink-0 flex-col items-center gap-2 bg-brand py-4 text-white md:flex">
      <Link to="/" aria-label={t('Nexus, accueil')} className="mb-4 rounded-xl">
        <Logo size={42} tile={false} />
      </Link>
      <Link to="/" aria-label={t('Discussions')} title={t('Discussions')} className="grid size-12 place-items-center rounded-2xl bg-white/20">
        <Icon icon={faComments} size={20} />
      </Link>
      <RailButton icon={faPenToSquare} label={t('Nouvelle conversation')} onClick={() => openDialog('new')} />
      <span className="flex-1" />
      <RailButton
        icon={dark ? faSun : faMoon}
        label={dark ? t('Passer au thème clair') : t('Passer au thème sombre')}
        onClick={() => setTheme(dark ? 'light' : 'dark')}
      />
      <RailButton icon={faGear} label={t('Réglages')} onClick={() => openDialog('settings')} />
      <button type="button" aria-label={t('Mon profil')} title={me.name} onClick={() => openDialog('settings')} className="mt-2 rounded-2xl">
        <Avatar user={me} size={42} />
      </button>
    </nav>
  )
}

const RailButton = ({ icon, label, onClick }: { icon: IconDefinition; label: string; onClick: () => void }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    className="grid size-12 place-items-center rounded-2xl text-white/85 hover:bg-white/15 hover:text-white"
  >
    <Icon icon={icon} size={20} />
  </button>
)
