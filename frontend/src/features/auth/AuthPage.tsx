import { faCircleCheck, faCirclePlay } from '@fortawesome/free-solid-svg-icons'
import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Button, Field, PasswordField } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api, ApiError } from '../../lib/api'
import type { Account } from '../../lib/types'
import { AuthLayout, Notice } from './AuthLayout'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const passwordChanged = useLocation().state?.passwordChanged === true
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<'form' | 'demo' | null>(null)

  async function run(kind: 'form' | 'demo', request: () => Promise<Account>) {
    setBusy(kind)
    setErrors({})
    setNotice(null)
    try {
      setAccount(await request())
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

  return (
    <AuthLayout>
      <form onSubmit={submit} className="space-y-5" noValidate>
        <h1 className="text-3xl">{isRegister ? 'Créer un compte' : 'Se connecter'}</h1>
        {passwordChanged && !notice && (
          <p role="status" className="flex items-start gap-2.5 rounded-xl bg-accent/10 px-3.5 py-2.5">
            <Icon icon={faCircleCheck} className="mt-0.5 text-accent" /> Ton mot de passe est modifié. Connecte-toi avec le nouveau.
          </p>
        )}
        {notice && <Notice>{notice}</Notice>}

        {isRegister && (
          <>
            <Field label="Nom" name="name" autoComplete="name" maxLength={60} required error={errors.name} />
            <Field
              label="Pseudo"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              maxLength={30}
              required
              error={errors.username}
              hint="Les autres te trouvent grâce à lui."
            />
          </>
        )}
        <Field
          label="Adresse e-mail"
          name="email"
          type="email"
          autoComplete="email"
          required
          error={errors.email}
          hint={isRegister ? 'Elle sert aussi à récupérer ton mot de passe.' : undefined}
        />
        <div>
          <PasswordField
            label="Mot de passe"
            name="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            error={errors.password}
            hint={isRegister ? '8 caractères minimum.' : undefined}
          />
          {!isRegister && (
            <Link to="/mot-de-passe-oublie" className="mt-2 inline-block py-1 text-sm font-semibold text-accent hover:underline">
              Mot de passe oublié ?
            </Link>
          )}
        </div>

        <Button type="submit" busy={busy === 'form'} disabled={busy !== null} className="w-full">
          {isRegister ? 'Créer mon compte' : 'Se connecter'}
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
          <Icon icon={faCirclePlay} className="text-accent" /> {busy === 'demo' ? 'Préparation de la démo…' : 'Essayer la démo'}
        </Button>
        <p className="mt-2 text-center text-sm text-muted">Sans inscription, avec des contacts fictifs.</p>
      </div>

      <p className="mt-8 text-muted">
        {isRegister ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
        <Link to={isRegister ? '/connexion' : '/inscription'} className="font-semibold text-accent hover:underline">
          {isRegister ? 'Se connecter' : 'Créer un compte'}
        </Link>
      </p>
    </AuthLayout>
  )
}
