import { faAt, faCamera, faCheck, faQuoteLeft, faUser } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/Icon'
import { PhotoButton } from '../../components/PhotoButton'
import { Avatar, Button, Field, Notice } from '../../components/ui'
import { setAccount } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { keys, queryClient } from '../../lib/cache'
import { fieldErrors, formError, submitForm } from '../../lib/forms'
import type { Account } from '../../lib/types'
import { notify } from '../../stores/ui'

export function ProfileSettings({ me }: { me: Account }) {
  const saved = (account: Account) => {
    setAccount(account)
    // Mon nom et ma photo apparaissent aussi dans les conversations.
    void queryClient.invalidateQueries({ queryKey: keys.conversations })
    void queryClient.invalidateQueries({ queryKey: ['messages'] })
    notify('Profil enregistré', 'success')
  }
  const profile = useMutation({ mutationFn: (values: object) => api.patch<Account>('/user', values), onSuccess: saved })
  const errors = fieldErrors(profile.error)
  const problem = formError(profile.error)

  return (
    <form onSubmit={submitForm(profile.mutate)} className="space-y-4">
      {problem && <Notice>{problem}</Notice>}
      <div className="flex items-center gap-4">
        <Avatar user={me} size={76} />
        <PhotoButton url="/user/avatar" onSaved={saved}>
          <Icon icon={faCamera} size={16} /> Changer la photo
        </PhotoButton>
      </div>
      <Field label="Nom" icon={faUser} name="name" defaultValue={me.name} maxLength={60} required error={errors.name} />
      <Field label="Pseudo" icon={faAt} name="username" defaultValue={me.username} maxLength={30} required error={errors.username} />
      <Field
        label="Bio"
        icon={faQuoteLeft}
        name="bio"
        defaultValue={me.bio ?? ''}
        maxLength={160}
        placeholder="Quelques mots sur toi"
        error={errors.bio}
      />
      <Button type="submit" busy={profile.isPending}>
        <Icon icon={faCheck} size={16} /> Enregistrer le profil
      </Button>
    </form>
  )
}
