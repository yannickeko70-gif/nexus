import { useMutation } from '@tanstack/react-query'
import { LogOut, Shield, ShieldOff, UserMinus, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Confirm, Dialog, Field, GroupAvatar, IconButton } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { dropConversation, putConversation } from '../../lib/cache'
import { conversationTitle, otherMember } from '../../lib/format'
import type { Conversation, Member, User } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notify, notifyError } from '../../stores/ui'
import { PeoplePicker } from '../people/PeoplePicker'

export function DetailsPanel({ conversation, isAdmin, onClose }: { conversation: Conversation; isAdmin: boolean; onClose: () => void }) {
  const me = useMe()
  const navigate = useNavigate()
  const online = usePresence((state) => state.online)
  const other = otherMember(conversation, me.id)
  const canManage = isAdmin && conversation.type === 'group'
  const [adding, setAdding] = useState(false)
  const [toRemove, setToRemove] = useState<Member | null>(null)
  const url = `/conversations/${conversation.id}`

  const rename = useMutation({
    mutationFn: (name: string) => api.patch<Conversation>(url, { name }),
    onSuccess: (updated) => {
      putConversation(updated)
      notify('Nom enregistré')
    },
    onError: notifyError,
  })
  const setRole = useMutation({
    mutationFn: (member: Member) => api.patch<Conversation>(`${url}/members/${member.id}`, { role: member.role === 'admin' ? 'member' : 'admin' }),
    onSuccess: putConversation,
    onError: notifyError,
  })
  const remove = useMutation({
    mutationFn: (member: Member) => api.delete(`${url}/members/${member.id}`),
    onSuccess: (_, member) => {
      if (member.id !== me.id) return
      dropConversation(conversation.id)
      navigate('/', { replace: true })
    },
    onError: notifyError,
  })

  const submitName = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get('name')).trim()
    if (name && name !== conversation.name) rename.mutate(name)
  }

  const leaving = toRemove?.id === me.id

  return (
    <aside aria-label="Informations" className="fixed inset-0 z-30 flex flex-col overflow-y-auto border-l border-line bg-surface lg:static lg:w-80 lg:shrink-0">
      <header className="flex items-center justify-between px-5 py-3">
        <h2 className="text-lg">Informations</h2>
        <IconButton label="Fermer" onClick={onClose} className="text-muted hover:bg-sunken">
          <X size={20} />
        </IconButton>
      </header>

      <div className="space-y-6 px-5 pb-6">
        <div className="flex flex-col items-center gap-3 text-center">
          {other ? <Avatar user={other} size={96} /> : <GroupAvatar members={conversation.members.filter((member) => member.id !== me.id)} size={96} />}
          <div>
            <p className="font-display text-xl font-semibold">{conversationTitle(conversation, me.id)}</p>
            {other && <p className="text-muted">@{other.username}</p>}
          </div>
          {other?.bio && <p>{other.bio}</p>}
        </div>

        {canManage && (
          <form onSubmit={submitName} className="space-y-3">
            <Field key={conversation.name} label="Nom du groupe" name="name" defaultValue={conversation.name ?? ''} maxLength={60} required />
            <Button type="submit" variant="quiet" busy={rename.isPending} className="w-full">
              Renommer le groupe
            </Button>
          </form>
        )}

        {conversation.type === 'group' && (
          <section>
            <h3 className="mb-2 font-semibold">{conversation.members.length} membres</h3>
            {canManage && (
              <Button variant="quiet" className="mb-3 w-full" onClick={() => setAdding(true)}>
                <UserPlus size={18} aria-hidden="true" /> Ajouter des membres
              </Button>
            )}
            <ul className="space-y-1">
              {conversation.members.map((member) => (
                <li key={member.id} className="flex items-center gap-3 py-1">
                  <Avatar user={member} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{member.id === me.id ? `${member.name} (toi)` : member.name}</span>
                    <span className="block text-sm text-muted">
                      {[member.role === 'admin' && 'Administrateur', online.has(member.id) && 'En ligne'].filter(Boolean).join(', ') || `@${member.username}`}
                    </span>
                  </span>
                  {canManage && member.id !== me.id && (
                    <span className="flex">
                      <IconButton
                        label={member.role === 'admin' ? `Retirer le rôle d'administrateur à ${member.name}` : `Nommer ${member.name} administrateur`}
                        disabled={setRole.isPending}
                        onClick={() => setRole.mutate(member)}
                        className="text-muted hover:bg-sunken"
                      >
                        {member.role === 'admin' ? <ShieldOff size={18} /> : <Shield size={18} />}
                      </IconButton>
                      <IconButton label={`Retirer ${member.name} du groupe`} onClick={() => setToRemove(member)} className="text-danger hover:bg-danger/10">
                        <UserMinus size={18} />
                      </IconButton>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Button variant="danger" className="mt-6 w-full" onClick={() => setToRemove(conversation.members.find((member) => member.id === me.id) ?? null)}>
              <LogOut size={18} aria-hidden="true" /> Quitter le groupe
            </Button>
          </section>
        )}
      </div>

      {adding && <AddMembersDialog conversation={conversation} onClose={() => setAdding(false)} />}
      {toRemove && (
        <Confirm
          title={leaving ? 'Quitter le groupe ?' : `Retirer ${toRemove.name} ?`}
          text={
            leaving
              ? "Tu n'auras plus accès aux messages. Un administrateur devra t'ajouter de nouveau pour que tu reviennes."
              : "Cette personne n'aura plus accès aux messages du groupe."
          }
          action={leaving ? 'Quitter' : 'Retirer'}
          onConfirm={() => remove.mutate(toRemove)}
          onClose={() => setToRemove(null)}
        />
      )}
    </aside>
  )
}

function AddMembersDialog({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const [selected, setSelected] = useState<User[]>([])
  const add = useMutation({
    mutationFn: () => api.post<Conversation>(`/conversations/${conversation.id}/members`, { user_ids: selected.map((user) => user.id) }),
    onSuccess: (updated) => {
      putConversation(updated)
      onClose()
    },
    onError: notifyError,
  })

  return (
    <Dialog title="Ajouter des membres" onClose={onClose}>
      <PeoplePicker
        selected={selected}
        excluded={conversation.members.map((member) => member.id)}
        onToggle={(user) => setSelected((list) => (list.some((item) => item.id === user.id) ? list.filter((item) => item.id !== user.id) : [...list, user]))}
      />
      <Button className="mt-4 w-full" busy={add.isPending} disabled={selected.length === 0} onClick={() => add.mutate()}>
        Ajouter au groupe
      </Button>
    </Dialog>
  )
}
