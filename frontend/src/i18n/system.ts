import { t } from './index'

/**
 * Lignes d'information d'un groupe. Le serveur les enregistre une seule fois, en français,
 * alors que les membres n'ont pas tous la même langue : elles sont traduites à l'affichage.
 */
const LINES: [RegExp, string][] = [
  [/^(.+) a créé le groupe$/, '{0} a créé le groupe'],
  [/^(.+) a renommé le groupe « (.+) »$/, '{0} a renommé le groupe « {1} »'],
  [/^(.+) a changé la photo du groupe$/, '{0} a changé la photo du groupe'],
  [/^(.+) a rejoint le groupe avec le lien d'invitation$/, "{0} a rejoint le groupe avec le lien d'invitation"],
  [/^(.+) a quitté le groupe$/, '{0} a quitté le groupe'],
  [/^(.+) a épinglé un message$/, '{0} a épinglé un message'],
  [
    /^(.+) a activé les messages éphémères : ils disparaissent après 24 heures$/,
    '{0} a activé les messages éphémères : ils disparaissent après 24 heures',
  ],
  [
    /^(.+) a activé les messages éphémères : ils disparaissent après 7 jours$/,
    '{0} a activé les messages éphémères : ils disparaissent après 7 jours',
  ],
  [/^(.+) a désactivé les messages éphémères$/, '{0} a désactivé les messages éphémères'],
  [/^(.+?) a ajouté (.+)$/, '{0} a ajouté {1}'],
  [/^(.+?) a retiré (.+)$/, '{0} a retiré {1}'],
]

export function systemText(body: string | null) {
  for (const [pattern, line] of LINES) {
    const match = body?.match(pattern)
    if (match) return t(line, ...match.slice(1))
  }
  return body ?? ''
}
