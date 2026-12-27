import { faArrowLeft, faCheck, faKey, faShieldHalved } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Icon } from '../../components/Icon'
import { Button, Field, Notice } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { fieldErrors, formError, submitForm } from '../../lib/forms'
import type { Account } from '../../lib/types'

/** Second temps de la connexion, quand la double authentification est activée. */
export function CodeStep({ onBack }: { onBack: (reason?: string) => void }) {
  const [recovery, setRecovery] = useState(false)
  const send = useMutation({
    mutationFn: (values: object) => api.post<Account>('/login/code', values),
    onSuccess: setAccount,
    onError: (error) => {
      const { expired } = fieldErrors(error)
      if (expired) onBack(expired)
    },
  })
  const problem = formError(send.error)

  return (
    <form onSubmit={submitForm(send.mutate)} className="space-y-5">
      <button type="button" onClick={() => onBack()} className="flex items-center gap-2 py-1 text-sm font-semibold text-accent">
        <Icon icon={faArrowLeft} size={14} /> Retour
      </button>
      <div>
        <h1 className="text-3xl">Encore une étape</h1>
        <p className="mt-1.5 text-muted">
          {recovery ? "Entre l'un des codes de secours que tu as gardés." : "Ouvre ton application d'authentification et entre le code de Nexus."}
        </p>
      </div>
      {problem && <Notice>{problem}</Notice>}
      <Field
        key={recovery ? 'recovery' : 'app'}
        label={recovery ? 'Code de secours' : 'Code à 6 chiffres'}
        icon={recovery ? faKey : faShieldHalved}
        name="code"
        inputMode={recovery ? 'text' : 'numeric'}
        autoComplete={recovery ? 'off' : 'one-time-code'}
        autoCapitalize="none"
        maxLength={recovery ? 12 : 7}
        required
        autoFocus
        error={fieldErrors(send.error).code}
      />
      <Button type="submit" className="w-full" busy={send.isPending}>
        <Icon icon={faCheck} size={16} /> Vérifier
      </Button>
      <button
        type="button"
        onClick={() => {
          send.reset()
          setRecovery(!recovery)
        }}
        className="py-1 text-sm font-semibold text-accent hover:underline"
      >
        {recovery ? "Utiliser le code de l'application" : "Je n'ai pas mon téléphone"}
      </button>
    </form>
  )
}
