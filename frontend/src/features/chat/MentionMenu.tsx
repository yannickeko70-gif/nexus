import { t } from '../../i18n'
import { Avatar } from '../../components/ui'
import type { Member } from '../../lib/types'

type Props = { people: Member[]; active: number; onPick: (person: Member) => void }

/** Propose les membres pendant qu'on tape « @ ». */
export const MentionMenu = ({ people, active, onPick }: Props) => (
  <ul
    id="mentions"
    role="listbox"
    aria-label={t('Mentionner')}
    className="pop absolute bottom-full left-0 z-20 mb-2 max-h-64 w-72 max-w-full overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-xl"
  >
    {people.map((person, index) => (
      <li
        key={person.id}
        id={`mention-${person.id}`}
        role="option"
        aria-selected={index === active}
        // « mousedown » : la zone de saisie garde le curseur.
        onMouseDown={(event) => {
          event.preventDefault()
          onPick(person)
        }}
        className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 ${index === active ? 'bg-accent/12' : 'hover:bg-sunken'}`}
      >
        <Avatar user={person} size={32} />
        <span className="min-w-0 text-[15px] leading-tight">
          <span className="block truncate font-semibold">{person.name}</span>
          <span className="block truncate text-sm text-muted">@{person.username}</span>
        </span>
      </li>
    ))}
  </ul>
)
