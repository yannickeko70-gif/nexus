import { t } from '../../i18n'
import { faEnvelope, faKey, faTrashCan, faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Icon } from '../../components/Icon'
import { Button, Dialog, Notice, PasswordField } from '../../components/ui'
import { leave } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { fieldErrors, formError, submitForm } from '../../lib/forms'
import { disablePush } from '../../lib/push'
import type { Account } from '../../lib/types'
import { notify } from '../../stores/ui'
import { Devices } from './Devices'
import { TwoFactor } from './TwoFactor'

export function SecuritySettings({ me }: { me: Account }) {
  const form = useRef<HTMLFormElement>(null)
  const [deleting, setDeleting] = useState(false)
  const password = useMutation({
    mutationFn: (values: object) => api.put<void>('/user/password', values),
    onSuccess: () => {
      form.current?.reset()
      notify(t('Mot de passe modifié'), 'success')
    },
  })
  const errors = fieldErrors(password.error)
  const problem = formError(password.error)

  return (
    <div className="space-y-8">
      <p className="flex items-center gap-3 text-muted">
        <Icon icon={faEnvelope} size={16} /> <span className="min-w-0 truncate">{me.email}</span>
      </p>

      <form ref={form} onSubmit={submitForm(password.mutate)} className="space-y-4">
        {problem && <Notice>{problem}</Notice>}
        <input type="text" name="username" autoComplete="username" value={me.email} readOnly hidden />
        <PasswordField
          label={t('Mot de passe actuel')}
          name="current_password"
          autoComplete="current-password"
          required
          error={errors.current_password}
        />
        <PasswordField
          label={t('Nouveau mot de passe')}
          name="password"
          autoComplete="new-password"
          required
          hint={t('8 caractères minimum.')}
          error={errors.password}
        />
        <Button type="submit" variant="quiet" busy={password.isPending}>
          <Icon icon={faKey} size={15} /> {t('Changer le mot de passe')}
        </Button>
      </form>

      <TwoFactor me={me} />
      <Devices />

      <section className="border-t border-line pt-6">
        <h4 className="font-semibold">{t('Supprimer mon compte')}</h4>
        <p className="mt-1 mb-3 text-sm text-muted">{t('Ton profil, tes messages et tes fichiers sont effacés pour toujours.')}</p>
        <Button variant="danger" onClick={() => setDeleting(true)}>
          <Icon icon={faTrashCan} size={15} /> {t('Supprimer mon compte')}
        </Button>
      </section>

      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
    </div>
  )
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
  const remove = useMutation({
    mutationFn: (values: object) => api.delete<void>('/user', values),
    onSuccess: async () => {
      await Promise.race([disablePush().catch(() => null), new Promise((resolve) => setTimeout(resolve, 2000))])
      leave()
    },
  })
  const errors = fieldErrors(remove.error)
  const problem = formError(remove.error)

  return (
    <Dialog title={t('Supprimer ton compte ?')} onClose={onClose}>
      <form onSubmit={submitForm(remove.mutate)} className="space-y-5">
        <p className="flex gap-3 rounded-xl bg-danger/10 px-3.5 py-3 text-danger">
          <Icon icon={faTriangleExclamation} className="mt-0.5" />
          <span>{t("C'est définitif : on ne pourra pas récupérer tes conversations.")}</span>
        </p>
        {problem && <Notice>{problem}</Notice>}
        <PasswordField
          label={t('Ton mot de passe, pour confirmer')}
          name="password"
          autoComplete="current-password"
          required
          error={errors.password}
        />
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="quiet" onClick={onClose}>
            {t('Garder mon compte')}
          </Button>
          <Button type="submit" variant="danger" busy={remove.isPending}>
            {t('Supprimer pour toujours')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
