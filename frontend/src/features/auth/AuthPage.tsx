import { faCirclePlay, faEnvelope, faUser } from '@fortawesome/free-regular-svg-icons'
import { t } from '../../i18n'
import { faAt, faCircleCheck, faRightToBracket, faUserPlus } from '@fortawesome/free-solid-svg-icons'
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Button, Field, PasswordField, Notice } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api, ApiError } from '../../lib/api'
import type { Account } from '../../lib/types'
import { CodeStep } from './CodeStep'
import { AuthLayout } from './AuthLayout'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const passwordChanged = useLocation().state?.passwordChanged === true
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [needsCode, setNeedsCode] = useState(false)
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null)

  async function run(kind: 'form' | 'demo', request: () => Promise<Account | { two_factor: true; id?: undefined }>) {
    setBusy(kind)
    setErrors({})
    setNotice(null)
    try {
      const result = await request()
      if (result.id !== undefined) return setAccount(result)
      setNeedsCode(true)
      setBusy(null)
    } catch (error) {
      const failure = error as ApiError
      if (Object.keys(failure.fields ?? {}).length > 0) setErrors(failure.fields)
      else setNotice(failure.message)
      setBusy(null)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    void run('form', () => api.post<Account>(isRegister ? '/register' : '/login', values))
  }

  if (needsCode) {
    return (
      <AuthLayout>
        <CodeStep
          onBack={(reason) => {
            setNeedsCode(false)
            setNotice(reason ?? null)
          }}
        />
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <div>
          <h1 className="text-[1.75rem] leading-tight">{isRegister ? t('Bienvenue sur Nexus') : t('Content de te revoir')}</h1>
          <p className="mt-1.5 text-muted">
            {isRegister ? t('Crée ton compte en une minute, puis retrouve tes proches.') : t('Connecte-toi pour reprendre tes conversations.')}
          </p>
        </div>
        {passwordChanged && !notice && (
          <p role="status" className="flex items-start gap-2.5 rounded-[10px] bg-accent/10 px-3.5 py-2.5">
            <Icon icon={faCircleCheck} className="mt-0.5 text-accent" /> {t("C'est fait ! Connecte-toi avec ton nouveau mot de passe.")}
          </p>
        )}
        {notice && <Notice>{notice}</Notice>}

        {isRegister && (
          <>
            <Field label={t('Ton nom')} icon={faUser} name="name" autoComplete="name" maxLength={60} required error={errors.name} />
            <Field
              label={t('Ton pseudo')}
              icon={faAt}
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              maxLength={30}
              required
              error={errors.username}
              hint={t('Tes amis te trouveront grâce à lui.')}
            />
          </>
        )}
        <Field
          label={t('Adresse e-mail')}
          icon={faEnvelope}
          name="email"
          type="email"
          autoComplete="email"
          required
          error={errors.email}
          hint={isRegister ? t('Elle servira aussi si tu oublies ton mot de passe.') : undefined}
        />
        <div>
          <PasswordField
            label={t('Mot de passe')}
            name="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            error={errors.password}
            hint={isRegister ? t('8 caractères minimum.') : undefined}
          />
          {!isRegister && (
            <Link to="/mot-de-passe-oublie" className="mt-2 inline-block py-1 text-sm font-medium text-accent hover:underline">
              {t('Mot de passe oublié ?')}
            </Link>
          )}
        </div>

        <Button type="submit" busy={busy === 'form'} disabled={busy !== null} className="w-full">
          <Icon icon={isRegister ? faUserPlus : faRightToBracket} size={16} /> {isRegister ? t('Créer mon compte') : t('Se connecter')}
        </Button>
      </form>

      <div className="mt-3">
        <Button
          variant="quiet"
          className="w-full"
          busy={busy === 'demo'}
          disabled={busy !== null}
          onClick={() => run('demo', () => api.post<Account>('/demo'))}
        >
          <Icon icon={faCirclePlay} className="text-accent" /> {busy === 'demo' ? t('On prépare ta démo…') : t('Essayer la démo')}
        </Button>
        <p className="mt-2 text-center text-sm text-balance text-muted">{t('Juste pour voir ? Sans inscription, avec des contacts fictifs.')}</p>
      </div>

      <p className="mt-8 text-muted">
        {isRegister ? `${t('Déjà un compte ?')} ` : `${t('Pas encore de compte ?')} `}
        <Link to={isRegister ? '/connexion' : '/inscription'} className="font-semibold text-accent hover:underline">
          {isRegister ? t('Se connecter') : t('Créer un compte')}
        </Link>
      </p>
    </AuthLayout>
  )
}
