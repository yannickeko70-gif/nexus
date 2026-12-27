// Vérifie que chaque texte passé à t() ou plural() a sa traduction anglaise, et qu'aucune ne sert plus.
// Lancé par « npm run lint » et par GitHub à chaque envoi.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const source = new URL('../src', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const files = readdirSync(source, { recursive: true })
  .map(String)
  .filter((file) => /\.tsx?$/.test(file) && !/i18n[\\/]index\.ts$/.test(file))

const TEXT = String.raw`'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"`
const clean = (text) => text.replace(/\\(['"\\])/g, '$1')
const used = new Set()

for (const file of files) {
  const code = readFileSync(join(source, file), 'utf8')
  for (const [, one, two] of code.matchAll(new RegExp(String.raw`(?<![\w.])t\(\s*(?:${TEXT})`, 'g'))) used.add(clean(one ?? two))
  for (const call of code.matchAll(new RegExp(String.raw`(?<![\w.])plural\([^'"]*(?:${TEXT}),\s*(?:${TEXT})`, 'g'))) {
    call
      .slice(1)
      .filter((text) => text !== undefined)
      .forEach((text) => used.add(clean(text)))
  }
  // Lignes d'information des groupes, et présentations des contacts de la démo.
  if (/i18n[\\/]system\.ts$/.test(file))
    for (const [, one, two] of code.matchAll(new RegExp(String.raw`\$/,\s*(?:${TEXT})`, 'g'))) used.add(clean(one ?? two))
}
for (const bio of ['Développeuse web, café et TypeScript', 'Toujours partant pour un foot', 'UX designer', 'Data et randonnée']) used.add(bio)

if (process.argv.includes('--list')) {
  console.log([...used].join('\n'))
  process.exit()
}

const dictionary = JSON.parse(readFileSync(join(source, 'i18n/en.json'), 'utf8'))
const holes = (text) => (text.match(/\{\d\}/g) ?? []).sort().join()
const problems = [
  ...[...used].filter((text) => !(text in dictionary)).map((text) => `Traduction manquante : ${text}`),
  ...Object.keys(dictionary)
    .filter((text) => !used.has(text))
    .map((text) => `Traduction inutilisée : ${text}`),
  ...Object.entries(dictionary)
    .filter(([from, to]) => holes(from) !== holes(to))
    .map(([text]) => `Variables différentes : ${text}`),
]

if (problems.length > 0) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`${used.size} textes traduits.`)
