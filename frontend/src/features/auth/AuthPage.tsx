import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Button, Field, Logo } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api, ApiError } from '../../lib/api'
import type { Account } from '../../lib/types'
import { PalabreTree } from './PalabreTree'

export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isRegister = mode === 'register'
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setErrors({})
    setNotice(null)
    try {
      const values = Object.fromEntries(new FormData(event.currentTarget))
      setAccount(await api.post<Account>(isRegister ? '/register' : '/login', values))
    } catch (error) {
      const failure = error as ApiError
      if (Object.keys(failure.fields ?? {}).length > 0) setErrors(failure.fields)
      else setNotice(failure.message)
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-full flex-col lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="flex shrink-0 flex-col overflow-hidden bg-canopy px-6 pt-5 text-canopy-ink lg:p-10">
        <p className="flex items-center gap-3 font-display text-2xl font-bold">
          <Logo size={34} /> Palabre
        </p>
        <div className="mx-auto h-36 w-full max-w-xl sm:h-52 lg:h-auto lg:flex-1 lg:content-center">
          <PalabreTree className="mx-auto w-72 sm:w-96 lg:w-full" />
        </div>
        <p className="hidden max-w-md text-lg text-canopy-muted lg:block">
          Sous l'arbre à palabres, on s'assoit et on discute. Ici aussi : à deux ou en groupe, en direct.
        </p>
      </div>

      <main className="flex flex-1 items-start justify-center bg-surface px-6 py-10 lg:items-center">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5" noValidate>
          <h1 className="text-3xl">{isRegister ? 'Créer un compte' : 'Se connecter'}</h1>

          {notice && (
            <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2.5 text-danger">
              {notice}
            </p>
          )}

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
          <Field label="Adresse e-mail" name="email" type="email" autoComplete="email" required error={errors.email} />
          <Field
            label="Mot de passe"
            name="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            error={errors.password}
            hint={isRegister ? '8 caractères minimum.' : undefined}
          />

          <Button type="submit" busy={busy} className="w-full">
            {isRegister ? 'Créer mon compte' : 'Se connecter'}
          </Button>

          <p className="text-muted">
            {isRegister ? 'Déjà un compte ? ' : 'Pas encore de compte ? '}
            <Link to={isRegister ? '/connexion' : '/inscription'} className="font-semibold text-leaf underline underline-offset-4">
              {isRegister ? 'Se connecter' : 'Créer un compte'}
            </Link>
          </p>
        </form>
      </main>
    </div>
  )
}
