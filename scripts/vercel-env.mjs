// Prépare « vercel.env » : les seules variables à importer dans Vercel, tirées de backend/.env.
import { readFileSync, writeFileSync } from 'node:fs'

const NEEDED = [
  'APP_KEY',
  'DB_URL',
  'STORAGE_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_KEY',
  'STORAGE_SECRET',
  'STORAGE_BUCKET',
  'PUSHER_APP_ID',
  'PUSHER_APP_KEY',
  'PUSHER_APP_SECRET',
  'PUSHER_APP_CLUSTER',
  'MAIL_USERNAME',
  'MAIL_PASSWORD',
  'VAPID_PUBLIC_KEY',
  'VAPID_PRIVATE_KEY',
]

let content
try {
  content = readFileSync(new URL('../backend/.env', import.meta.url), 'utf8')
} catch {
  console.error("backend/.env n'existe pas. Lance d'abord « npm run setup ».")
  process.exit(1)
}

const values = Object.fromEntries(
  content
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map(([, key, value]) => [key, value.replace(/^(["'])(.*)\1$/, '$2')]),
)

const missing = NEEDED.filter((key) => !values[key])
if (missing.length > 0) {
  console.error(`Il manque dans backend/.env : ${missing.join(', ')}`)
  process.exit(1)
}
if (values.DB_URL.includes('[')) {
  console.error('DB_URL contient encore [YOUR-PASSWORD] : remplace-le, crochets compris, par ton mot de passe.')
  process.exit(1)
}
if (!values.DB_URL.includes(':6543/')) {
  console.warn('Attention : DB_URL devrait utiliser le « Transaction pooler » (port 6543).')
}

writeFileSync(new URL('../vercel.env', import.meta.url), NEEDED.map((key) => `${key}="${values[key]}"`).join('\n') + '\n')
console.log('vercel.env est prêt. Importe-le dans Vercel, puis supprime-le : il contient tes secrets.')
