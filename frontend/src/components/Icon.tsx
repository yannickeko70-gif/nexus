import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

type Props = { icon: IconDefinition; size?: number; className?: string; label?: string }

/** Icône Font Awesome. Sans « label », elle est décorative et ignorée par les lecteurs d'écran. */
export function Icon({ icon, size = 18, className, label }: Props) {
  return (
    <span
      className={`inline-flex shrink-0 ${className ?? ''}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={label}
    >
      <FontAwesomeIcon icon={icon} style={{ fontSize: size }} fixedWidth />
    </span>
  )
}
