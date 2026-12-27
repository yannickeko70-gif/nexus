import { t } from '../../i18n'
import { faCheck, faCircleCheck, faCopy, faKey, faMobileScreen, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { renderSVG } from 'uqr'
import { Icon } from '../../components/Icon'
import { Button, Dialog, Field, Notice, PasswordField } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { fieldErrors, formError, submitForm } from '../../lib/forms'
import type { Account } from '../../lib/types'
import { notify } from '../../stores/ui'

type Codes = { recovery_codes: string[]; account: Account }
type Setup = { secret: string; uri: string }

/** Un second code, donné par une application, en plus du mot de passe. */
export function TwoFactor({ me }: { me: Account }) {
  const [dialog, setDialog] = useState<'enable' | 'codes' | 'disable' | null>(null)
  const close = () => setDialog(null)

  return (
    <section>
      <h4 className="flex items-center gap-2 font-semibold">
        {t('Double authentification')}
        {me.two_factor && (
          <span className="flex items-center gap-1.5 rounded-full bg-accent/12 px-2.5 py-0.5 text-xs text-accent">
            <Icon icon={faCheck} size={10} /> {t('Activée')}
          </span>
        )}
      </h4>
      <p className="mt-1 mb-3 text-sm text-muted">
        {me.two_factor
          ? t('À chaque connexion, Nexus demande aussi le code de ton application.')
          : t("Même si quelqu'un trouve ton mot de passe, il ne pourra pas entrer sans le code de ton téléphone.")}
      </p>
      {me.two_factor ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="quiet" onClick={() => setDialog('codes')}>
            <Icon icon={faKey} size={15} /> {t('Nouveaux codes de secours')}
          </Button>
          <Button variant="danger" onClick={() => setDialog('disable')}>
            {t('Désactiver')}
          </Button>
        </div>
      ) : (
        <Button variant="quiet" onClick={() => setDialog('enable')}>
          <Icon icon={faShieldHalved} size={15} /> {t('Activer')}
        </Button>
      )}
      {dialog === 'enable' && <EnableDialog onClose={close} />}
      {dialog === 'codes' && <CodesDialog onClose={close} />}
      {dialog === 'disable' && <DisableDialog onClose={close} />}
    </section>
  )
}

function EnableDialog({ onClose }: { onClose: () => void }) {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const confirm = useMutation({
    mutationFn: (values: object) => api.post<Codes>('/user/two-factor/confirm', values),
    onSuccess: ({ recovery_codes, account }) => {
      setCodes(recovery_codes)
      setAccount(account)
    },
  })
  const qr = useMemo(
    () => setup && `data:image/svg+xml,${encodeURIComponent(renderSVG(setup.uri, { ecc: 'M', border: 0, blackColor: '#12142b' }))}`,
    [setup],
  )
  const problem = formError(confirm.error)

  return (
    <Dialog title={codes ? t('Garde tes codes de secours') : t('Activer la double authentification')} onClose={onClose}>
      {codes ? (
        <RecoveryCodes codes={codes} onDone={onClose} />
      ) : !setup || !qr ? (
        <PasswordStep<Setup> url="/user/two-factor" method="post" action={t('Continuer')} onSuccess={setSetup}>
          <p className="flex gap-3 rounded-xl bg-sunken px-3.5 py-3 text-sm">
            <Icon icon={faMobileScreen} className="mt-0.5 text-accent" />
            <span>
              {t(
                "Il te faut une application d'authentification sur ton téléphone : Google Authenticator, Microsoft Authenticator ou Mots de passe d'Apple.",
              )}
            </span>
          </p>
        </PasswordStep>
      ) : (
        <form onSubmit={submitForm(confirm.mutate)} className="space-y-5">
          <p>{t("Scanne ce QR code avec ton application, puis entre le code à 6 chiffres qu'elle affiche.")}</p>
          <img
            src={qr}
            alt={t("QR code pour l'application d'authentification")}
            className="mx-auto size-48 rounded-2xl border border-line bg-white p-4"
          />
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-accent">{t('Je suis déjà sur mon téléphone')}</summary>
            <p className="mt-2 text-muted">{t('Copie cette clé dans ton application :')}</p>
            <p className="mt-1 rounded-xl bg-sunken px-3 py-2 font-medium break-all select-all">{setup.secret.match(/.{4}/g)!.join(' ')}</p>
          </details>
          {problem && <Notice>{problem}</Notice>}
          <Field
            label={t('Code à 6 chiffres')}
            icon={faShieldHalved}
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            required
            autoFocus
            error={fieldErrors(confirm.error).code}
          />
          <Button type="submit" className="w-full" busy={confirm.isPending}>
            <Icon icon={faCheck} size={16} /> {t('Activer')}
          </Button>
        </form>
      )}
    </Dialog>
  )
}

function CodesDialog({ onClose }: { onClose: () => void }) {
  const [codes, setCodes] = useState<string[] | null>(null)
  return (
    <Dialog title={t('Nouveaux codes de secours')} onClose={onClose}>
      {codes ? (
        <RecoveryCodes codes={codes} onDone={onClose} />
      ) : (
        <PasswordStep<Codes>
          url="/user/two-factor/codes"
          method="post"
          action={t('Créer 8 codes')}
          onSuccess={(data) => setCodes(data.recovery_codes)}
        >
          <p className="text-muted">{t('Tes anciens codes ne marcheront plus.')}</p>
        </PasswordStep>
      )}
    </Dialog>
  )
}

const DisableDialog = ({ onClose }: { onClose: () => void }) => (
  <Dialog title={t('Désactiver la double authentification ?')} onClose={onClose}>
    <PasswordStep<Account>
      url="/user/two-factor"
      method="delete"
      action={t('Désactiver')}
      danger
      onSuccess={(account) => {
        setAccount(account)
        notify(t('Double authentification désactivée'), 'success')
        onClose()
      }}
    >
      <p className="text-muted">{t('Ton mot de passe suffira de nouveau pour entrer dans ton compte.')}</p>
    </PasswordStep>
  </Dialog>
)

type StepProps<T> = {
  url: string
  method: 'post' | 'delete'
  action: string
  danger?: boolean
  onSuccess: (data: T) => void
  children: ReactNode
}

function PasswordStep<T>({ url, method, action, danger, onSuccess, children }: StepProps<T>) {
  const send = useMutation({ mutationFn: (values: object) => api[method]<T>(url, values), onSuccess })
  const problem = formError(send.error)
  return (
    <form onSubmit={submitForm(send.mutate)} className="space-y-5">
      {children}
      {problem && <Notice>{problem}</Notice>}
      <PasswordField
        label={t('Ton mot de passe')}
        name="password"
        autoComplete="current-password"
        required
        autoFocus
        error={fieldErrors(send.error).password}
      />
      <Button type="submit" variant={danger ? 'danger' : 'primary'} className="w-full" busy={send.isPending}>
        {action}
      </Button>
    </form>
  )
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const copy = () =>
    navigator.clipboard?.writeText(codes.join('\n')).then(
      () => notify(t('Codes copiés'), 'success'),
      () => notify(t("Les codes n'ont pas pu être copiés."), 'error'),
    )

  return (
    <div className="space-y-5">
      <p>{t("Si tu perds ton téléphone, un de ces codes te laissera entrer. Chacun ne sert qu'une fois, et on ne te les montrera plus.")}</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-sunken px-4 py-4 text-center font-semibold tabular-nums select-all">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button variant="quiet" className="flex-1" onClick={copy}>
          <Icon icon={faCopy} size={15} /> {t('Copier')}
        </Button>
        <Button className="flex-1" onClick={onDone}>
          <Icon icon={faCircleCheck} size={16} /> {t("C'est noté")}
        </Button>
      </div>
    </div>
  )
}
