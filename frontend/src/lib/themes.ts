import { t } from '../i18n'
/** Couleurs et fonds d'une conversation. Mêmes noms que Conversation::THEMES et WALLPAPERS dans l'API ; couleurs dans index.css. */
export const THEMES = [
  { value: null, label: 'Nexus' },
  { value: 'coral', label: t('Corail') },
  { value: 'amber', label: t('Ambre') },
  { value: 'forest', label: t('Forêt') },
  { value: 'violet', label: t('Violet') },
  { value: 'rose', label: t('Rose') },
  { value: 'graphite', label: t('Graphite') },
] as const

export const WALLPAPERS = [
  { value: null, label: t('Uni') },
  { value: 'dots', label: t('Points') },
  { value: 'grid', label: t('Carreaux') },
  { value: 'waves', label: t('Vagues') },
  { value: 'glow', label: t('Lueur') },
] as const

/** Durées des messages éphémères. À garder identiques à Conversation::TTLS dans l'API. */
export const TTLS = [
  { value: null, label: t('Désactivés') },
  { value: 86400, label: t('24 heures') },
  { value: 604800, label: t('7 jours') },
] as const

export const ttlLabel = (ttl: number | null) => TTLS.find((item) => item.value === ttl)?.label ?? t('Désactivés')
