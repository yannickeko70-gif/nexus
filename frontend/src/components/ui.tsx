import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faCheck, faEye, faEyeSlash, faXmark } from '@fortawesome/free-solid-svg-icons'
import { Icon } from './Icon'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react'
import type { User } from '../lib/types'
import { usePresence } from '../stores/presence'

const AVATAR_COLORS = ['#3949d1', '#0f7b8a', '#8a3fd1', '#c23b78', '#1f6fd6', '#2c7a55', '#b4562a', '#5b56c9']

type AvatarProps = { user: Pick<User, 'id' | 'name' | 'avatar_url'>; size?: number; showStatus?: boolean }

export function Avatar({ user, size = 44, showStatus = false }: AvatarProps) {
  // Photo introuvable : on revient aux initiales.
  const [broken, setBroken] = useState<string | null>(null)
  const online = usePresence((state) => showStatus && state.online.has(user.id))
  const initials = user.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => [...word][0])
    .join('')
    .toUpperCase()

  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {user.avatar_url && user.avatar_url !== broken ? (
        <img src={user.avatar_url} alt="" onError={() => setBroken(user.avatar_url)} className="tile size-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="tile flex size-full items-center justify-center font-semibold text-white"
          style={{ background: AVATAR_COLORS[user.id % AVATAR_COLORS.length], fontSize: size * 0.36 }}
        >
          {initials}
        </span>
      )}
      {online && (
        <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-surface bg-[#1fb866]">
          <span className="sr-only">En ligne</span>
        </span>
      )}
    </span>
  )
}

/** Avatar d'un groupe : ses deux premiers membres superposés. */
export function GroupAvatar({ members, size = 44 }: { members: AvatarProps['user'][]; size?: number }) {
  const [first, second] = members
  if (!second) return first ? <Avatar user={first} size={size} /> : null
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <span className="absolute top-0 right-0">
        <Avatar user={first} size={size * 0.68} />
      </span>
      <span className="absolute bottom-0 left-0">
        <Avatar user={second} size={size * 0.68} />
      </span>
    </span>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'quiet' | 'danger'; busy?: boolean }

const VARIANTS = {
  primary: 'bg-brand text-white hover:bg-brand-deep',
  quiet: 'border border-line bg-surface text-ink hover:bg-sunken',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
}

export function Button({ variant = 'primary', busy, disabled, className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[15px] font-semibold disabled:opacity-55 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  )
}

export function IconButton({ label, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex size-10 shrink-0 items-center justify-center rounded-lg disabled:opacity-40 ${className}`}
      {...props}
    />
  )
}

type FieldProps = ComponentProps<'input'> & { label: string; error?: string; hint?: string; trailing?: ReactNode }

export function Field({ label, error, hint, trailing, ...props }: FieldProps) {
  const id = useId()
  const note = error ?? hint
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          className={`field ${trailing ? 'pr-12' : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          {...props}
        />
        {trailing}
      </div>
      {note && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? 'text-danger' : 'text-muted'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
      className="w-[min(30rem,calc(100vw-2rem))] max-h-[min(44rem,calc(100dvh-2rem))] rounded-2xl bg-surface text-ink"
    >
      <div className="flex max-h-[inherit] flex-col">
        <header className="flex items-center justify-between gap-4 py-3 pr-3 pl-5">
          <h2 id={titleId} className="text-xl">
            {title}
          </h2>
          <IconButton label="Fermer" onClick={onClose} className="text-muted hover:bg-sunken">
            <Icon icon={faXmark} size={20} />
          </IconButton>
        </header>
        <div className="min-h-0 overflow-y-auto px-5 pb-5">{children}</div>
      </div>
    </dialog>
  )
}

type ConfirmProps = { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }

export function Confirm({ title, text, action, onConfirm, onClose }: ConfirmProps) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p className="text-muted">{text}</p>
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="quiet" onClick={onClose}>
          Annuler
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            onClose()
            onConfirm()
          }}
        >
          {action}
        </Button>
      </div>
    </Dialog>
  )
}

/** Bulle du logo. « tile » ajoute le carré bleu de l'icône ; sans lui, la bulle se pose sur un fond de marque. */
export function Logo({ size = 32, tile = true }: { size?: number; tile?: boolean }) {
  return (
    <svg viewBox={tile ? '0 0 1024 1024' : '150 140 730 780'} width={size} height={size} aria-hidden="true" className="shrink-0">
      {tile && <rect width="1024" height="1024" rx="230" fill="#2b3bff" />}
      <path
        fill="#fff"
        d="M392 172h240a210 210 0 0 1 210 210v180a210 210 0 0 1-210 210H440L312 877c-32 26-68 8-68-29v-94c0-40-62-74-62-192V382a210 210 0 0 1 210-210z"
      />
      <path
        fill="none"
        stroke={tile ? '#2b3bff' : 'var(--brand)'}
        strokeWidth="88"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M392 612V332l240 280V332"
      />
      <circle cx="632" cy="332" r="76" fill="#ff9466" />
    </svg>
  )
}

export type Delivery = 'sent' | 'delivered' | 'read'

const DELIVERY = {
  sent: { label: 'Envoyé', double: false, blue: false },
  delivered: { label: 'Reçu', double: true, blue: false },
  read: { label: 'Lu', double: true, blue: true },
}

/** Une coche : envoyé. Deux coches : reçu. Deux coches bleues : lu. */
export function Ticks({ status, size = 13 }: { status: Delivery; size?: number }) {
  const { label, double, blue } = DELIVERY[status]
  return (
    <span role="img" aria-label={label} title={label} className={`inline-flex shrink-0 ${blue ? 'text-read' : ''}`}>
      <FontAwesomeIcon icon={faCheck} style={{ fontSize: size }} />
      {double && <FontAwesomeIcon icon={faCheck} style={{ fontSize: size, marginLeft: -size * 0.5 }} />}
    </span>
  )
}

export function PasswordField(props: Omit<ComponentProps<typeof Field>, 'type' | 'trailing'> & { startVisible?: boolean }) {
  const { startVisible = false, ...field } = props
  const [visible, setVisible] = useState(startVisible)
  return (
    <Field
      {...field}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      trailing={
        <button
          type="button"
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
          className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-xl text-muted hover:text-ink"
        >
          <Icon icon={visible ? faEyeSlash : faEye} size={17} />
        </button>
      }
    />
  )
}

export function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string
  checked: boolean
  disabled?: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50 ${checked ? 'bg-brand' : 'bg-muted/50'}`}
    >
      <span className={`absolute top-1 left-1 size-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  )
}
