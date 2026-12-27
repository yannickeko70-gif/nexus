import { t, plural } from '../../i18n'
import { faArrowLeft, faCommentDots, faLinkSlash, faRightToBracket, faUserPlus } from '@fortawesome/free-solid-svg-icons'
import { useMutation, useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Avatar, Button, EmptyState, Logo } from '../../components/ui'
import { useAccount } from '../../hooks/useAuth'
import { api, ApiError } from '../../lib/api'
import { putConversation } from '../../lib/cache'
import { rememberInvite } from '../../lib/invites'
import type { Conversation, User } from '../../lib/types'
import { notifyError } from '../../stores/ui'

type GroupInvite = { name: string; description: string | null; members_count: number }

/** Lien d'un groupe (/i/jeton), ouvert avec ou sans compte. */
export function GroupInvitePage() {
  const { token = '' } = useParams()
  const { data: me } = useAccount()
  const invite = useQuery({ queryKey: ['invite', token], queryFn: () => api.get<GroupInvite>(`/invites/${token}`), staleTime: 0, retry: false })
  const join = useOpen(() => api.post<Conversation>(`/invites/${token}/join`))

  if (invite.isPending) return <Card>{<p className="text-center text-muted">{t('Un instant…')}</p>}</Card>
  if (invite.isError) {
    const gone = invite.error instanceof ApiError && invite.error.status === 404
    return (
      <Card>
        <EmptyState icon={faLinkSlash} title={gone ? t('Ce lien ne marche plus') : t("L'invitation n'a pas pu s'ouvrir")}>
          {gone ? t("Il a été changé ou désactivé. Demande un nouveau lien à la personne qui te l'a envoyé.") : invite.error.message}
        </EmptyState>
      </Card>
    )
  }

  const { name, description, members_count } = invite.data
  return (
    <Card>
      <div className="flex flex-col items-center gap-3 text-center">
        <Avatar user={{ id: members_count, name, avatar_url: null }} size={76} square />
        <p className="text-muted">{t("On t'invite à rejoindre")}</p>
        <h1 className="-mt-2 text-[1.75rem] leading-tight text-balance">{name}</h1>
        <p className="text-muted">{plural(members_count, '{0} membre', '{0} membres')}</p>
        {description && <p className="break-words whitespace-pre-line">{description}</p>}
      </div>
      {me && !me.is_guest ? (
        <Button className="mt-7 w-full" busy={join.isPending} onClick={() => join.mutate()}>
          <Icon icon={faUserPlus} size={16} /> {t('Rejoindre le groupe')}
        </Button>
      ) : (
        <SignIn path={`/i/${token}`} isGuest={!!me} />
      )}
    </Card>
  )
}

/** Lien personnel (/u/pseudo) : écrire directement à quelqu'un. */
export function PersonInvitePage() {
  const username = (useParams().username ?? '').toLowerCase()
  const { data: me } = useAccount()
  const canSearch = !!me && !me.is_guest && me.username !== username
  const person = useQuery({
    queryKey: ['person', username],
    queryFn: () =>
      api.get<User[]>(`/users?search=${encodeURIComponent(username)}`).then((list) => list.find((user) => user.username === username) ?? null),
    enabled: canSearch,
    staleTime: 0,
  })
  const write = useOpen(() => api.post<Conversation>('/conversations', { type: 'direct', user_id: person.data!.id }))

  if (me?.username === username) {
    return (
      <Card>
        <EmptyState icon={faCommentDots} title={t("C'est ton propre lien")}>
          {t("Envoie-le à tes amis : en l'ouvrant, ils pourront t'écrire.")}
        </EmptyState>
      </Card>
    )
  }
  if (canSearch && person.isPending) return <Card>{<p className="text-center text-muted">{t('Un instant…')}</p>}</Card>
  if (canSearch && !person.data) {
    return (
      <Card>
        <EmptyState icon={faLinkSlash} title={t('Personne introuvable')}>
          {person.isError ? person.error.message : t("@{0} n'existe pas ou n'est pas joignable. Son pseudo a peut-être changé.", username)}
        </EmptyState>
      </Card>
    )
  }

  const user = person.data
  return (
    <Card>
      <div className="flex flex-col items-center gap-3 text-center">
        {user ? <Avatar user={user} size={76} /> : <Logo size={72} />}
        <h1 className="text-[1.75rem] leading-tight text-balance">{user ? user.name : `@${username}`}</h1>
        <p className="-mt-2 text-muted">{user ? `@${username}` : t("t'invite à discuter sur Nexus")}</p>
        {user?.bio && <p>{user.is_demo ? t(user.bio) : user.bio}</p>}
      </div>
      {user ? (
        <Button className="mt-7 w-full" busy={write.isPending} onClick={() => write.mutate()}>
          <Icon icon={faCommentDots} size={16} /> {t('Écrire un message')}
        </Button>
      ) : (
        <SignIn path={`/u/${username}`} isGuest={!!me} />
      )}
    </Card>
  )
}

/** Ouvre la conversation obtenue. */
function useOpen(request: () => Promise<Conversation>) {
  const navigate = useNavigate()
  return useMutation({
    mutationFn: request,
    onSuccess: (conversation) => {
      putConversation(conversation)
      navigate(`/c/${conversation.id}`, { replace: true })
    },
    onError: notifyError,
  })
}

function SignIn({ path, isGuest }: { path: string; isGuest: boolean }) {
  if (isGuest) return <p className="mt-7 text-center text-muted">{t('Tu es dans la démo. Quitte-la et crée un compte, puis rouvre ce lien.')}</p>

  const link = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-[15px] font-semibold'
  return (
    <div className="mt-7 space-y-2.5">
      <Link to="/inscription" onClick={() => rememberInvite(path)} className={`${link} bg-brand text-white hover:bg-brand-deep`}>
        <Icon icon={faUserPlus} size={16} /> {t('Créer un compte')}
      </Link>
      <Link to="/connexion" onClick={() => rememberInvite(path)} className={`${link} border border-line hover:bg-sunken`}>
        <Icon icon={faRightToBracket} size={16} /> {t("J'ai déjà un compte")}
      </Link>
    </div>
  )
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-dvh place-items-center bg-chrome px-4 py-10">
    <main className="w-full max-w-sm">
      <p className="chrome mb-6 flex items-center justify-center gap-2.5 text-xl font-semibold tracking-tight">
        <Logo size={32} tile={false} /> Nexus
      </p>
      <div className="rounded-2xl bg-surface p-7">{children}</div>
      <Link to="/" className="chrome mx-auto mt-5 flex w-fit items-center gap-2 py-2 text-sm font-medium text-muted hover:text-ink">
        <Icon icon={faArrowLeft} size={13} /> {t('Aller sur Nexus')}
      </Link>
    </main>
  </div>
)
