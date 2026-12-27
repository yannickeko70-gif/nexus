const KEY = 'nexus-invitation'

export const personLink = (username: string) => `${window.location.origin}/u/${username}`
export const groupLink = (token: string) => `${window.location.origin}/i/${token}`

/** Garde l'invitation pendant la connexion ou l'inscription. */
export function rememberInvite(path: string) {
  try {
    sessionStorage.setItem(KEY, path)
  } catch {
    // Stockage bloqué : il suffira de rouvrir le lien une fois connecté.
  }
}

export function pendingInvite() {
  try {
    const path = sessionStorage.getItem(KEY)
    return path && /^\/[iu]\/[\w.]+$/.test(path) ? path : null
  } catch {
    return null
  }
}

export function forgetInvite() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Rien à oublier.
  }
}
