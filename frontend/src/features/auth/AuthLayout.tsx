import { LOCALES, locale, setLocale, t } from '../../i18n'
import type { ReactNode } from 'react'
import { Avatar, Logo, Ticks, type Delivery } from '../../components/ui'

type Line = { text: string; time?: string; status?: Delivery }

const LINES: Line[] = [
  { text: t('On répète la présentation à 18 h ?'), time: '17:42' },
  { text: t('Oui, je réserve la salle.'), time: '17:43', status: 'read' },
  { text: t('Super ! Je ramène le café.'), time: '17:44' },
  { text: t("J'arrive dans dix minutes."), time: '17:51', status: 'delivered' },
]

/** Écrans avant connexion : le même cadre bleu nuit que l'application, un aperçu fidèle à gauche, le formulaire sur la feuille. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-chrome lg:grid lg:grid-cols-[1fr_1fr] xl:grid-cols-[1.1fr_1fr]">
      <div className="chrome flex shrink-0 flex-col px-6 pt-[max(1.75rem,env(safe-area-inset-top))] pb-7 lg:justify-between lg:p-12">
        <p className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
          <Logo size={34} tile={false} /> Nexus
        </p>
        <div className="mx-auto w-full max-w-lg max-lg:contents">
          <p className="mt-3 text-muted lg:mt-0 lg:text-[2.75rem] lg:leading-[1.1] lg:font-semibold lg:tracking-[-0.03em] lg:text-balance lg:text-ink">
            {t('Tes conversations, en direct.')}
          </p>
          <Preview />
        </div>
        <span className="hidden h-8 lg:block" />
      </div>

      <main className="flex flex-1 items-start justify-center rounded-t-3xl bg-surface px-6 pt-9 pb-[max(2rem,env(safe-area-inset-bottom))] lg:my-2.5 lg:mr-2.5 lg:items-center lg:rounded-2xl lg:py-10">
        <div className="w-full max-w-[23.5rem]">
          {children}
          <p className="mt-9 flex items-center gap-5 text-sm">
            {LOCALES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                lang={value}
                aria-pressed={locale === value}
                onClick={() => setLocale(value)}
                className={`py-1 ${locale === value ? 'font-medium text-ink' : 'text-muted hover:text-ink'}`}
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

/** Une vraie discussion de Nexus, avec les mêmes bulles et les mêmes coches. */
const Preview = () => (
  <div className="mt-10 hidden overflow-hidden rounded-2xl bg-white text-[#14172f] lg:block" aria-hidden="true">
    <div className="flex items-center gap-3 border-b border-[#e4e6f0] px-5 py-3.5">
      <Avatar user={{ id: 5, name: 'Inès Benali', avatar_url: null }} size={36} />
      <span className="leading-tight">
        <span className="block font-semibold">Inès Benali</span>
        <span className="block text-[13px] text-[#17714a]">{t('En ligne')}</span>
      </span>
    </div>
    <div className="flex flex-col gap-3 px-5 py-5">
      {LINES.map(({ text, time, status }) => (
        <div key={text} className={`flex max-w-[80%] flex-col gap-1 ${status ? 'items-end self-end' : 'items-start'}`}>
          <span className={`rounded-[18px] px-4 py-2 ${status ? 'rounded-br-[5px] bg-[#2b3bff] text-white' : 'rounded-bl-[5px] bg-[#eff0f6]'}`}>
            {text}
          </span>
          <span className="flex items-center gap-1.5 px-1 text-xs text-[#5c6079]">
            {time}
            {status && (
              <span className={status === 'read' ? '[&_*]:text-[#2b3bff]' : ''}>
                <Ticks status={status} size={12} />
              </span>
            )}
          </span>
        </div>
      ))}
    </div>
  </div>
)
