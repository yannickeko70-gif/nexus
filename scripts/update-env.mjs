// Complète backend/.env sans toucher à tes valeurs : lignes manquantes, nom de l'appli, clés des notifications.
import { generateKeyPairSync } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('../backend/.env', import.meta.url)
let content
try {
  content = readFileSync(file, 'utf8')
} catch {
  console.error("backend/.env n'existe pas. Lance « npm run setup ».")
  process.exit(1)
}
const eol = content.includes('\r\n') ? '\r\n' : '\n'
const example = readFileSync(new URL('../backend/.env.example', import.meta.url), 'utf8')

const pattern = (key) => new RegExp(`^${key}=(.*)$`, 'm')
const read = (key) => content.match(pattern(key))?.[1].trim()
const write = (key, value) => {
  if (pattern(key).test(content)) content = content.replace(pattern(key), () => `${key}=${value}`)
  else content = `${content.trimEnd()}${eol}${key}=${value}${eol}`
}

const added = []
for (const [, key, value] of example.matchAll(/^([A-Z_]+)=(.*?)\r?$/gm)) {
  if (read(key) === undefined) {
    write(key, value)
    added.push(key)
  }
}

if (read('APP_NAME') === 'Palabre') write('APP_NAME', 'Nexus')

if (!read('VAPID_PUBLIC_KEY') || !read('VAPID_PRIVATE_KEY')) {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
  const { x, y, d } = privateKey.export({ format: 'jwk' })
  const point = Buffer.concat([Buffer.from([4]), Buffer.from(x, 'base64url'), Buffer.from(y, 'base64url')])
  write('VAPID_PUBLIC_KEY', point.toString('base64url'))
  write('VAPID_PRIVATE_KEY', d)
  console.log('Clés des notifications créées.')
}

writeFileSync(file, content)
console.log(added.length > 0 ? `Lignes ajoutées à backend/.env : ${added.join(', ')}` : 'backend/.env est complet.')
if (!read('MAIL_USERNAME') || !read('MAIL_PASSWORD')) {
  console.log("Il reste à remplir MAIL_USERNAME et MAIL_PASSWORD pour l'envoi des codes par e-mail.")
}
