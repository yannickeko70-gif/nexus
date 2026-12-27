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

  if (invite.isPending) return <Card>{<p className="text-center text-muted">Un instant…</p>}</Card>
  if (invite.isError) {
    const gone = invite.error instanceof ApiError && invite.error.status === 404
    return (
      <Card>
        <EmptyState icon={faLinkSlash} title={gone ? 'Ce lien ne marche plus' : "L'invitation n'a pas pu s'ouvrir"}>
          {gone ? 'Il a été changé ou désactivé. Demande un nouveau lien à la personne qui te l’a envoyé.' : invite.error.message}
        </EmptyState>
      </Card>
    )
  }

  const { name, description, members_count } = invite.data
  return (
    <Card>
      <div className="flex flex-col items-center gap-3 text-center">
        <Avatar user={{ id: members_count, name, avatar_url: null }} size={88} />
        <p className="text-muted">On t'invite à rejoindre</p>
        <h1 className="-mt-2 text-3xl text-balance">{name}</h1>
        <p className="text-muted">
          {members_count} membre{members_count > 1 ? 's' : ''}
        </p>
        {description && <p className="break-words whitespace-pre-line">{description}</p>}
      </div>
      {me && !me.is_guest ? (
        <Button className="mt-7 w-full" busy={join.isPending} onClick={() => join.mutate()}>
          <Icon icon={faUserPlus} size={16} /> Rejoindre le groupe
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
        <EmptyState icon={faCommentDots} title="C'est ton propre lien">
          Envoie-le à tes amis : en l'ouvrant, ils pourront t'écrire.
        </EmptyState>
      </Card>
    )
  }
  if (canSearch && person.isPending) return <Card>{<p className="text-center text-muted">Un instant…</p>}</Card>
  if (canSearch && !person.data) {
    return (
      <Card>
        <EmptyState icon={faLinkSlash} title="Personne introuvable">
          {person.isError ? person.error.message : `@${username} n'existe pas ou n'est pas joignable. Son pseudo a peut-être changé.`}
        </EmptyState>
      </Card>
    )
  }

  const user = person.data
  return (
    <Card>
      <div className="flex flex-col items-center gap-3 text-center">
        {user ? <Avatar user={user} size={88} /> : <Logo size={72} />}
        <h1 className="text-3xl text-balance">{user ? user.name : `@${username}`}</h1>
        <p className="-mt-2 text-muted">{user ? `@${username}` : "t'invite à discuter sur Nexus"}</p>
        {user?.bio && <p>{user.bio}</p>}
      </div>
      {user ? (
        <Button className="mt-7 w-full" busy={write.isPending} onClick={() => write.mutate()}>
          <Icon icon={faCommentDots} size={16} /> Écrire un message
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
  if (isGuest) return <p className="mt-7 text-center text-muted">Tu es dans la démo. Quitte-la et crée un compte, puis rouvre ce lien.</p>

  const link = 'inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] font-semibold'
  return (
    <div className="mt-7 space-y-2.5">
      <Link to="/inscription" onClick={() => rememberInvite(path)} className={`${link} bg-brand text-white hover:bg-brand-deep`}>
        <Icon icon={faUserPlus} size={16} /> Créer un compte
      </Link>
      <Link to="/connexion" onClick={() => rememberInvite(path)} className={`${link} border border-line hover:bg-sunken`}>
        <Icon icon={faRightToBracket} size={16} /> J'ai déjà un compte
      </Link>
    </div>
  )
}

const Card = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-full place-items-center bg-ground px-4 py-10">
    <main className="w-full max-w-sm">
      <div className="rounded-3xl border border-line bg-surface p-7">{children}</div>
      <Link to="/" className="mx-auto mt-5 flex w-fit items-center gap-2 py-2 text-sm font-semibold text-muted hover:text-ink">
        <Icon icon={faArrowLeft} size={13} /> Aller sur Nexus
      </Link>
    </main>
  </div>
)
