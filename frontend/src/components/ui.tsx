import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ComponentProps, type ReactNode } from 'react'
import type { User } from '../lib/types'
import { usePresence } from '../stores/presence'

const AVATAR_COLORS = ['#c2410c', '#0f766e', '#7c3aed', '#be185d', '#1d4ed8', '#4d7c0f', '#a16207', '#9f1239']

type AvatarProps = { user: Pick<User, 'id' | 'name' | 'avatar_url'>; size?: number; showStatus?: boolean }

export function Avatar({ user, size = 44, showStatus = false }: AvatarProps) {
  const online = usePresence((state) => showStatus && state.online.has(user.id))
  const initials = user.name.split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()

  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      {user.avatar_url ? (
        <img src={user.avatar_url} alt="" className="leaf size-full object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="leaf flex size-full items-center justify-center font-semibold text-white"
          style={{ background: AVATAR_COLORS[user.id % AVATAR_COLORS.length], fontSize: size * 0.36 }}
        >
          {initials}
        </span>
      )}
      {online && (
        <span className="absolute right-0 bottom-0 size-3 rounded-full border-2 border-canopy bg-[#4ade80]">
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
  primary: 'bg-own text-own-ink hover:brightness-110',
  quiet: 'border border-line bg-surface text-ink hover:bg-sunken',
  danger: 'border border-danger/40 text-danger hover:bg-danger/10',
}

export function Button({ variant = 'primary', busy, disabled, className = '', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-[15px] font-semibold disabled:opacity-55 ${VARIANTS[variant]} ${className}`}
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

export function Field({ label, error, hint, ...props }: ComponentProps<'input'> & { label: string; error?: string; hint?: string }) {
  const id = useId()
  const note = error ?? hint
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input
        id={id}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        {...props}
      />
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
            <X size={20} />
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

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <span aria-hidden="true" className="leaf inline-flex items-center justify-center gap-[9%] bg-mango" style={{ width: size, height: size }}>
      {[0, 1, 2].map((dot) => (
        <span key={dot} className="size-[13%] rounded-full bg-mango-ink" />
      ))}
    </span>
  )
}
