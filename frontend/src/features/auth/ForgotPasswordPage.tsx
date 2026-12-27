import { faEnvelope } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import { faArrowLeft, faCheck, faKey, faPaperPlane } from '@fortawesome/free-solid-svg-icons'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Button, Field, PasswordField, Notice } from '../../components/ui'
import { api, ApiError } from '../../lib/api'
import { AuthLayout } from './AuthLayout'

const RESEND_DELAY = 60

/** Trois étapes : adresse e-mail, code reçu, nouveau mot de passe. */
export function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [step, setStep] = useState<'email' | 'code' | 'password'>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<ApiError | null>(null)
  const [busy, setBusy] = useState(false)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait === 0) return
    const timer = setTimeout(() => setWait(wait - 1), 1000)
    return () => clearTimeout(timer)
  }, [wait])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(failure as ApiError)
    } finally {
      setBusy(false)
    }
  }

  const sendCode = () =>
    run(async () => {
      await api.post('/password/code', { email })
      setCode('')
      setStep('code')
      setWait(RESEND_DELAY)
    })

  const verify = (value: string) =>
    run(async () => {
      const result = await api.post<{ token: string }>('/password/verify', { email, code: value })
      setToken(result.token)
      setStep('password')
    })

  const save = () =>
    run(async () => {
      await api.post('/password/reset', { email, token, password })
      navigate('/connexion', { replace: true, state: { passwordChanged: true } })
    })

  const onSubmit = (action: () => void) => (event: FormEvent) => {
    event.preventDefault()
    if (!busy) action()
  }

  const fields = error?.fields ?? {}
  const general = error && !fields.email && !fields.code && !fields.password ? error.message : null

  return (
    <AuthLayout>
      <Link to="/connexion" className="mb-6 inline-flex items-center gap-2 py-1 text-sm font-semibold text-accent hover:underline">
        <Icon icon={faArrowLeft} size={14} /> {t('Retour à la connexion')}
      </Link>

      {step === 'email' && (
        <form onSubmit={onSubmit(sendCode)} className="space-y-5" noValidate>
          <h1 className="text-[1.75rem] leading-tight">{t('Ça arrive à tout le monde')}</h1>
          <p className="text-muted">{t("Donne-nous l'adresse e-mail de ton compte, on t'envoie un code à 6 chiffres.")}</p>
          {general && <Notice>{general}</Notice>}
          <Field
            label={t('Adresse e-mail')}
            icon={faEnvelope}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoFocus
            error={fields.email}
          />
          <Button type="submit" busy={busy} disabled={!email.trim()} className="w-full">
            <Icon icon={faPaperPlane} size={16} /> {t('Recevoir le code')}
          </Button>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={onSubmit(() => verify(code))} className="space-y-5" noValidate>
          <h1 className="text-[1.75rem] leading-tight">{t('Regarde tes e-mails')}</h1>
          <p className="text-muted">
            {t('Si un compte existe pour')} <strong className="font-semibold break-all text-ink">{email}</strong>
            {t(", un code vient d'y être envoyé. Il est valable 10 minutes. Regarde aussi dans les courriers indésirables.")}
          </p>
          {general && <Notice>{general}</Notice>}
          <Field
            label={t('Code à 6 chiffres')}
            inputMode="numeric"
            autoComplete="one-time-code"
            className="field py-3 text-center text-2xl font-bold tracking-[0.4em] sm:text-2xl"
            value={code}
            maxLength={6}
            autoFocus
            error={fields.code}
            onChange={(event) => {
              const value = event.target.value.replace(/\D/g, '')
              setCode(value)
              if (value.length === 6 && !busy) void verify(value)
            }}
          />
          <Button type="submit" busy={busy} disabled={code.length !== 6} className="w-full">
            <Icon icon={faCheck} size={16} /> {t('Vérifier le code')}
          </Button>
          <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm font-semibold">
            <button type="button" disabled={wait > 0 || busy} onClick={sendCode} className="py-1 text-accent disabled:text-muted">
              {wait > 0 ? t('Renvoyer le code dans {0} s', wait) : t('Renvoyer le code')}
            </button>
            <button type="button" onClick={() => setStep('email')} className="py-1 text-accent">
              {t("Changer d'adresse")}
            </button>
          </div>
        </form>
      )}

      {step === 'password' && (
        <form onSubmit={onSubmit(save)} className="space-y-5" noValidate>
          <h1 className="text-[1.75rem] leading-tight">{t('Choisis un nouveau mot de passe')}</h1>
          <p className="text-muted">
            {t("Il s'affiche pour que tu puisses le vérifier. Tous tes appareils seront déconnectés, puis tu te connecteras avec lui.")}
          </p>
          {general && <Notice>{general}</Notice>}
          <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
          <PasswordField
            label={t('Nouveau mot de passe')}
            name="password"
            startVisible
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoFocus
            hint={t('8 caractères minimum.')}
            error={fields.password}
          />
          <Button type="submit" busy={busy} disabled={password.length < 8} className="w-full">
            <Icon icon={faKey} size={16} /> {t('Enregistrer le mot de passe')}
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
