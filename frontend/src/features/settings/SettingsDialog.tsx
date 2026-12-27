import { useMutation } from '@tanstack/react-query'
import { faCamera, faRightFromBracket } from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useRef, type FormEvent } from 'react'
import { Avatar, Button, Dialog, Field, PasswordField } from '../../components/ui'
import { logout, setAccount, useMe } from '../../hooks/useAuth'
import { api, ApiError } from '../../lib/api'
import { keys, queryClient } from '../../lib/cache'
import { shrinkImage } from '../../lib/images'
import type { Account } from '../../lib/types'
import { DeviceSettings } from './DeviceSettings'
import { BlockedPeople } from './BlockedPeople'
import { notify, notifyError, setTheme, useUi, type Theme } from '../../stores/ui'

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Automatique' },
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
]

const fieldsOf = (error: Error | null) => (error instanceof ApiError ? error.fields : {})

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const me = useMe()
  const theme = useUi((state) => state.theme)
  const fileInput = useRef<HTMLInputElement>(null)
  const passwordForm = useRef<HTMLFormElement>(null)

  const saved = (account: Account) => {
    setAccount(account)
    // Mon nom et ma photo apparaissent aussi dans les conversations.
    void queryClient.invalidateQueries({ queryKey: keys.conversations })
    void queryClient.invalidateQueries({ queryKey: ['messages'] })
    notify('Profil enregistré')
  }

  const profile = useMutation({
    mutationFn: (values: object) => api.patch<Account>('/user', values),
    onSuccess: saved,
  })
  const avatar = useMutation({
    mutationFn: async (original: File) => {
      // Une photo de téléphone est bien trop grande pour un avatar.
      const file = await shrinkImage(original, 640, 150 * 1024)
      if (file.size > 2 * 1024 * 1024) throw new Error('Choisis une photo de moins de 2 Mo.')
      const form = new FormData()
      form.append('avatar', file)
      return api.post<Account>('/user/avatar', form)
    },
    onSuccess: saved,
    onError: notifyError,
  })
  const password = useMutation({
    mutationFn: (values: object) => api.put<void>('/user/password', values),
    onSuccess: () => {
      passwordForm.current?.reset()
      notify('Mot de passe modifié')
    },
  })
  const signOut = useMutation({ mutationFn: logout, onError: notifyError })

  const submit = (mutation: { mutate: (values: object) => void }) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    mutation.mutate(Object.fromEntries(new FormData(event.currentTarget)))
  }

  const profileErrors = fieldsOf(profile.error)
  const passwordErrors = fieldsOf(password.error)
  const otherError = [profile.error, password.error].find((error) => error && Object.keys(fieldsOf(error)).length === 0)

  return (
    <Dialog title="Réglages" onClose={onClose}>
      <div className="space-y-8">
        {otherError && (
          <p role="alert" className="text-danger">
            {otherError.message}
          </p>
        )}

        <form onSubmit={submit(profile)} className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar user={me} size={72} />
            <Button variant="quiet" busy={avatar.isPending} onClick={() => fileInput.current?.click()}>
              <Icon icon={faCamera} size={18} aria-hidden="true" /> Changer la photo
            </Button>
            <input
              ref={fileInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (file) avatar.mutate(file)
              }}
            />
          </div>
          <Field label="Nom" name="name" defaultValue={me.name} maxLength={60} required error={profileErrors.name} />
          <Field label="Pseudo" name="username" defaultValue={me.username} maxLength={30} required error={profileErrors.username} />
          <Field label="Bio" name="bio" defaultValue={me.bio ?? ''} maxLength={160} error={profileErrors.bio} />
          <Button type="submit" busy={profile.isPending}>
            Enregistrer le profil
          </Button>
        </form>

        <DeviceSettings publicKey={me.push_key} />

        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Apparence</legend>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-sunken p-1">
            {THEMES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={theme === value}
                onClick={() => setTheme(value)}
                className={`min-h-10 rounded-md text-sm font-semibold ${theme === value ? 'bg-surface text-ink' : 'text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </fieldset>

        {!me.is_guest && <BlockedPeople />}

        {!me.is_guest && (
          <form ref={passwordForm} onSubmit={submit(password)} className="space-y-4">
            <input type="text" name="username" autoComplete="username" value={me.email} readOnly hidden />
            <PasswordField
              label="Mot de passe actuel"
              name="current_password"
              autoComplete="current-password"
              required
              error={passwordErrors.current_password}
            />
            <PasswordField
              label="Nouveau mot de passe"
              name="password"
              autoComplete="new-password"
              required
              hint="8 caractères minimum."
              error={passwordErrors.password}
            />
            <Button type="submit" variant="quiet" busy={password.isPending}>
              Changer le mot de passe
            </Button>
          </form>
        )}

        <Button variant="danger" className="w-full" busy={signOut.isPending} onClick={() => signOut.mutate()}>
          <Icon icon={faRightFromBracket} size={18} aria-hidden="true" /> {me.is_guest ? 'Quitter la démo' : 'Se déconnecter'}
        </Button>
      </div>
    </Dialog>
  )
}
