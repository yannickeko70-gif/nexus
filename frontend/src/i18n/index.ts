/**
 * Traduction de l'interface. Le texte français sert de clé : le code reste lisible, et un oubli s'affiche en français.
 * Le dictionnaire est chargé avant les écrans (voir main.tsx) : t() marche partout, même en dehors d'un composant.
 */
export type Locale = 'fr' | 'en'

export const LOCALES: { value: Locale; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'English' },
]

const KEY = 'nexus-language'
const isLocale = (value: string | null | undefined): value is Locale => value === 'fr' || value === 'en'

/** Le choix fait dans les réglages, sinon la langue du navigateur. Anglais pour toutes les autres langues. */
function readLocale(): Locale {
  try {
    const saved = localStorage.getItem(KEY)
    if (isLocale(saved)) return saved
  } catch {
    // Stockage bloqué : on suit le navigateur.
  }
  return navigator.languages.map((language) => language.slice(0, 2).toLowerCase()).find(isLocale) ?? 'en'
}

export let locale = readLocale()
let dictionary: Record<string, string> = {}

export async function loadLocale() {
  if (locale === 'en') {
    try {
      dictionary = (await import('./en.json')).default
    } catch {
      // Dictionnaire injoignable : mieux vaut une appli en français que pas d'appli.
      locale = 'fr'
    }
  }
  document.documentElement.lang = locale
}

/** Traduit un texte. « {0} », « {1} »… sont remplacés par les valeurs. */
export const t = (text: string, ...values: (string | number)[]) =>
  (dictionary[text] ?? text).replace(/\{(\d)\}/g, (hole, index) => String(values[Number(index)] ?? hole))

/** Singulier ou pluriel, selon la règle de la langue : « 0 vote » en français, « 0 votes » en anglais. */
export const plural = (count: number, one: string, many: string) => t(new Intl.PluralRules(locale).select(count) === 'one' ? one : many, count)

/** La page est rechargée : tous les textes changent d'un coup. */
export function setLocale(next: Locale) {
  if (next === locale) return
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Stockage bloqué : la langue du navigateur reviendra.
  }
  window.location.reload()
}
