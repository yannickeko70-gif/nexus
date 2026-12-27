import { LOCALES, locale, setLocale, t } from '../../i18n'
import { faGlobe } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import type { ReactNode } from 'react'
import { Logo, Ticks, type Delivery } from '../../components/ui'

type Line = { text: string; time: string; status?: Delivery }

const LINES: Line[] = [
  { text: t('On répète la présentation à 18 h ?'), time: '17:42' },
  { text: t('Oui, je réserve la salle.'), time: '17:43', status: 'read' },
  { text: t('Super ! Je ramène le café.'), time: '17:44' },
  { text: t("J'arrive dans dix minutes."), time: '17:51', status: 'delivered' },
]

/** Écrans avant connexion : la marque et un aperçu fidèle d'une discussion, puis le formulaire. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col lg:grid lg:grid-cols-[1.05fr_1fr]">
      <div className="flex shrink-0 flex-col justify-between overflow-hidden bg-[#2b3bff] px-6 py-6 text-white lg:p-12">
        <p className="flex items-center gap-3 text-2xl font-bold tracking-tight">
          <Logo size={40} tile={false} /> Nexus
        </p>

        <div className="hidden max-w-md flex-col gap-2.5 lg:flex" aria-hidden="true">
          {LINES.map((line) => (
            <div
              key={line.text}
              className={`w-fit max-w-[80%] rounded-2xl px-4 py-2.5 text-[17px] text-[#12142b] ${
                line.status ? 'self-end rounded-br-[5px] bg-[#dfe3ff]' : 'rounded-bl-[5px] bg-white'
              }`}
            >
              {line.text}
              <span className="ml-3 inline-flex translate-y-0.5 items-center gap-1.5 text-xs text-[#595e88]">
                {line.time}
                {line.status && (
                  <span className={line.status === 'read' ? '[&_*]:text-[#2b3bff]' : ''}>
                    <Ticks status={line.status} />
                  </span>
                )}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-3 max-w-md text-lg text-white/90 lg:mt-0 lg:text-4xl lg:leading-tight lg:text-balance lg:font-bold lg:tracking-tight lg:text-white">
          {t('Tes conversations, en direct.')}
        </p>
      </div>

      <main className="flex flex-1 items-start justify-center bg-surface px-6 py-10 lg:items-center">
        <div className="w-full max-w-sm">
          {children}
          <p className="mt-10 flex items-center gap-4 border-t border-line pt-4 text-sm">
            <Icon icon={faGlobe} size={14} className="text-muted" />
            {LOCALES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                lang={value}
                aria-pressed={locale === value}
                onClick={() => setLocale(value)}
                className={`py-1 font-semibold ${locale === value ? 'text-ink' : 'text-muted hover:text-ink'}`}
              >
                {label}
              </button>
            ))}
          </p>
        </div>
      </main>
    </div>
  )
}
