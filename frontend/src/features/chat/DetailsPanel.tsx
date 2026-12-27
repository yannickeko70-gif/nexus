import { useMutation } from '@tanstack/react-query'
import {
  faAlignLeft,
  faBan,
  faCamera,
  faCheck,
  faChevronRight,
  faHourglassHalf,
  faImages,
  faPalette,
  faQrcode,
  faPen,
  faUserGroup,
  faBell,
  faBellSlash,
  faThumbtack,
  faRightFromBracket,
  faUserLarge,
  faUserMinus,
  faUserPlus,
  faUserShield,
  faXmark,
} from '@fortawesome/free-solid-svg-icons'
import { Icon } from '../../components/Icon'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Avatar, Button, Confirm, Dialog, ConversationAvatar, Field, Notice, IconButton, Switch } from '../../components/ui'
import { useMe } from '../../hooks/useAuth'
import { PhotoButton } from '../../components/PhotoButton'
import { fieldErrors, formError, submitForm } from '../../lib/forms'
import { api } from '../../lib/api'
import { dropConversation, putConversation, refreshConversation } from '../../lib/cache'
import { conversationTitle, firstName, otherMember } from '../../lib/format'
import { TTLS, ttlLabel } from '../../lib/themes'
import type { Conversation, Member, User } from '../../lib/types'
import { usePresence } from '../../stores/presence'
import { notify, notifyError } from '../../stores/ui'
import { GroupInviteDialog } from '../invites/GroupInviteDialog'
import { ChatStyleDialog } from './ChatStyleDialog'
import { PeoplePicker } from '../people/PeoplePicker'

export function DetailsPanel({
  conversation,
  isAdmin,
  onOpenMedia,
  onClose,
}: {
  conversation: Conversation
  isAdmin: boolean
  onOpenMedia: () => void
  onClose: () => void
}) {
  const me = useMe()
  const navigate = useNavigate()
  const online = usePresence((state) => state.online)
  const other = otherMember(conversation, me.id)
  const canManage = isAdmin && conversation.type === 'group'
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [toRemove, setToRemove] = useState<Member | null>(null)
  const url = `/conversations/${conversation.id}`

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

  const settings = useMutation({
    mutationFn: (values: { pinned?: boolean; mute?: string }) => api.patch<Conversation>(`${url}/settings`, values),
    onSuccess: putConversation,
    onError: notifyError,
  })
  const canOrganize = conversation.write_block === null && (canManage || conversation.type === 'direct')
  const [styling, setStyling] = useState(false)
  const [inviting, setInviting] = useState(false)
  const ttl = useMutation({
    mutationFn: (value: number | null) => api.put<Conversation>(`${url}/ttl`, { ttl: value }),
    onSuccess: putConversation,
    onError: notifyError,
  })
  const [blocking, setBlocking] = useState(false)
  const block = useMutation({
    mutationFn: () => api.post(`/users/${other!.id}/block`),
    onSuccess: () => refreshConversation(conversation.id),
    onError: notifyError,
  })

  const leaving = toRemove?.id === me.id

  return (
    <aside
      aria-label="Informations"
      className="fixed inset-0 z-30 flex flex-col overflow-y-auto border-l border-line bg-surface lg:static lg:w-80 lg:shrink-0"
    >
      <header className="flex items-center justify-between px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3">
        <h2 className="text-lg">Informations</h2>
        <IconButton label="Fermer" onClick={onClose} className="text-muted hover:bg-sunken">
          <Icon icon={faXmark} size={20} />
        </IconButton>
      </header>

      <div className="space-y-6 px-5 pb-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <ConversationAvatar conversation={conversation} meId={me.id} size={96} />
          <div>
            <p className="font-display text-xl font-semibold">{conversationTitle(conversation, me.id)}</p>
            {other && <p className="text-muted">@{other.username}</p>}
          </div>
          {(other?.bio ?? conversation.description) && <p className="break-words whitespace-pre-line">{other?.bio ?? conversation.description}</p>}
          {canManage && (
            <Button variant="quiet" onClick={() => setEditing(true)}>
              <Icon icon={faPen} size={14} /> Modifier le groupe
            </Button>
          )}
        </div>

        <section className="divide-y divide-line rounded-2xl border border-line">
          <button
            type="button"
            onClick={onOpenMedia}
            className="flex min-h-13 w-full items-center gap-3 rounded-t-2xl px-3.5 text-left hover:bg-sunken"
          >
            <Icon icon={faImages} size={16} className="text-muted" />
            <span className="flex-1 font-medium">Médias partagés</span>
            <Icon icon={faChevronRight} size={13} className="text-muted" />
          </button>
          <button type="button" onClick={() => setStyling(true)} className="flex min-h-13 w-full items-center gap-3 px-3.5 text-left hover:bg-sunken">
            <Icon icon={faPalette} size={16} className="text-muted" />
            <span className="flex-1 font-medium">Couleur et fond</span>
            <span data-chat-theme={conversation.theme} className="tile size-5 bg-brand" />
          </button>
          <label className="flex items-center gap-3 px-3.5 py-3">
            <Icon icon={faHourglassHalf} size={16} className="text-muted" />
            <span className="min-w-0 flex-1 font-medium">Messages éphémères</span>
            {canOrganize ? (
              <select
                value={conversation.message_ttl ?? ''}
                disabled={ttl.isPending}
                onChange={(event) => ttl.mutate(event.target.value ? Number(event.target.value) : null)}
                className="w-28 shrink-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm"
              >
                {TTLS.map(({ value, label }) => (
                  <option key={label} value={value ?? ''}>
                    {label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-sm text-muted">{ttlLabel(conversation.message_ttl)}</span>
            )}
          </label>
          <div className="flex items-center gap-3 px-3.5 py-3">
            <Icon icon={faThumbtack} size={16} className="text-muted" />
            <span className="flex-1 font-medium">Épingler en haut</span>
            <Switch
              label="Épingler la conversation"
              checked={conversation.pinned}
              disabled={settings.isPending}
              onChange={(pinned) => settings.mutate({ pinned })}
            />
          </div>
          <label className="flex items-center gap-3 px-3.5 py-3">
            <Icon icon={conversation.muted ? faBellSlash : faBell} size={16} className="text-muted" />
            <span className="min-w-0 flex-1 truncate font-medium">Alertes</span>
            <select
              value={conversation.muted ? 'muted' : 'off'}
              disabled={settings.isPending}
              onChange={(event) => settings.mutate({ mute: event.target.value })}
              className="w-32 shrink-0 rounded-lg border border-line bg-surface px-2 py-1.5 text-sm"
            >
              <option value="off">Activées</option>
              {conversation.muted && <option value="muted">En sourdine</option>}
              <option value="8h">Couper 8 heures</option>
              <option value="1w">Couper 1 semaine</option>
              <option value="always">Couper toujours</option>
            </select>
          </label>
        </section>

        {other && !other.is_demo && conversation.write_block !== 'blocked_by_me' && (
          <Button variant="danger" className="w-full" busy={block.isPending} onClick={() => setBlocking(true)}>
            <Icon icon={faBan} size={16} /> Bloquer {firstName(other)}
          </Button>
        )}

        {conversation.type === 'group' && (
          <section>
            <h3 className="mb-2 font-semibold">{conversation.members.length} membres</h3>
            {canManage && (
              <div className="mb-3 space-y-2">
                <Button variant="quiet" className="w-full" onClick={() => setAdding(true)}>
                  <Icon icon={faUserPlus} size={17} /> Ajouter des membres
                </Button>
                {!me.is_guest && (
                  <Button variant="quiet" className="w-full" onClick={() => setInviting(true)}>
                    <Icon icon={faQrcode} size={17} /> Lien et QR code d'invitation
                  </Button>
                )}
              </div>
            )}
            <ul className="space-y-1">
              {conversation.members.map((member) => (
                <li key={member.id} className="flex items-center gap-3 py-1">
                  <Avatar user={member} size={38} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{member.id === me.id ? `${member.name} (toi)` : member.name}</span>
                    <span className="block text-sm text-muted">
                      {[member.role === 'admin' && 'Administrateur', online.has(member.id) && 'En ligne'].filter(Boolean).join(', ') ||
                        `@${member.username}`}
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
                        {member.role === 'admin' ? <Icon icon={faUserLarge} size={18} /> : <Icon icon={faUserShield} size={18} />}
                      </IconButton>
                      <IconButton
                        label={`Retirer ${member.name} du groupe`}
                        onClick={() => setToRemove(member)}
                        className="text-danger hover:bg-danger/10"
                      >
                        <Icon icon={faUserMinus} size={18} />
                      </IconButton>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Button
              variant="danger"
              className="mt-6 w-full"
              onClick={() => setToRemove(conversation.members.find((member) => member.id === me.id) ?? null)}
            >
              <Icon icon={faRightFromBracket} size={18} aria-hidden="true" /> Quitter le groupe
            </Button>
          </section>
        )}
      </div>

      {styling && <ChatStyleDialog conversation={conversation} onClose={() => setStyling(false)} />}
      {inviting && <GroupInviteDialog conversation={conversation} onClose={() => setInviting(false)} />}
      {editing && <EditGroupDialog conversation={conversation} meId={me.id} onClose={() => setEditing(false)} />}
      {adding && <AddMembersDialog conversation={conversation} onClose={() => setAdding(false)} />}
      {blocking && other && (
        <Confirm
          title={`Bloquer ${other.name} ?`}
          text="Vous ne pourrez plus vous écrire, et cette personne ne te trouvera plus dans la recherche. Elle ne sera pas prévenue. Tu peux la débloquer à tout moment."
          action="Bloquer"
          onConfirm={() => block.mutate()}
          onClose={() => setBlocking(false)}
        />
      )}
      {toRemove && (
        <Confirm
          title={leaving ? 'Quitter le groupe ?' : `Retirer ${toRemove.name} ?`}
          text={
            leaving
              ? "Tu n'auras plus accès aux messages. Un administrateur devra t'ajouter de nouveau pour que tu reviennes."
              : `Cette personne n'aura plus accès aux messages du groupe.${conversation.invite_token ? " Le lien d'invitation sera changé pour qu'elle ne puisse pas revenir avec." : ''}`
          }
          action={leaving ? 'Quitter' : 'Retirer'}
          onConfirm={() => remove.mutate(toRemove)}
          onClose={() => setToRemove(null)}
        />
      )}
    </aside>
  )
}

function EditGroupDialog({ conversation, meId, onClose }: { conversation: Conversation; meId: number; onClose: () => void }) {
  const save = useMutation({
    mutationFn: (values: object) => api.patch<Conversation>(`/conversations/${conversation.id}`, values),
    onSuccess: (updated) => {
      putConversation(updated)
      notify('Groupe mis à jour', 'success')
      onClose()
    },
  })
  const errors = fieldErrors(save.error)
  const problem = formError(save.error)

  return (
    <Dialog title="Modifier le groupe" onClose={onClose}>
      <form onSubmit={submitForm(save.mutate)} className="space-y-4">
        {problem && <Notice>{problem}</Notice>}
        <div className="flex items-center gap-4">
          <ConversationAvatar conversation={conversation} meId={meId} size={72} />
          <PhotoButton url={`/conversations/${conversation.id}/avatar`} onSaved={putConversation}>
            <Icon icon={faCamera} size={16} /> Changer la photo
          </PhotoButton>
        </div>
        <Field
          label="Nom du groupe"
          icon={faUserGroup}
          name="name"
          defaultValue={conversation.name ?? ''}
          maxLength={60}
          required
          error={errors.name}
        />
        <Field
          label="Description"
          icon={faAlignLeft}
          name="description"
          defaultValue={conversation.description ?? ''}
          maxLength={300}
          placeholder="De quoi parle ce groupe ?"
          error={errors.description}
        />
        <Button type="submit" className="w-full" busy={save.isPending}>
          <Icon icon={faCheck} size={16} /> Enregistrer
        </Button>
      </form>
    </Dialog>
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
        onToggle={(user) =>
          setSelected((list) => (list.some((item) => item.id === user.id) ? list.filter((item) => item.id !== user.id) : [...list, user]))
        }
      />
      <Button className="mt-4 w-full" busy={add.isPending} disabled={selected.length === 0} onClick={() => add.mutate()}>
        <Icon icon={faUserPlus} size={16} /> Ajouter au groupe
      </Button>
    </Dialog>
  )
}
