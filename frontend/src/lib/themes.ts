/** Couleurs et fonds d'une conversation. Mêmes noms que Conversation::THEMES et WALLPAPERS dans l'API ; couleurs dans index.css. */
export const THEMES = [
  { value: null, label: 'Nexus' },
  { value: 'coral', label: 'Corail' },
  { value: 'amber', label: 'Ambre' },
  { value: 'forest', label: 'Forêt' },
  { value: 'violet', label: 'Violet' },
  { value: 'rose', label: 'Rose' },
  { value: 'graphite', label: 'Graphite' },
] as const

export const WALLPAPERS = [
  { value: null, label: 'Uni' },
  { value: 'dots', label: 'Points' },
  { value: 'grid', label: 'Carreaux' },
  { value: 'waves', label: 'Vagues' },
  { value: 'glow', label: 'Lueur' },
] as const

/** Durées des messages éphémères. À garder identiques à Conversation::TTLS dans l'API. */
export const TTLS = [
  { value: null, label: 'Désactivés' },
  { value: 86400, label: '24 heures' },
  { value: 604800, label: '7 jours' },
] as const

export const ttlLabel = (ttl: number | null) => TTLS.find((item) => item.value === ttl)?.label ?? 'Désactivés'
