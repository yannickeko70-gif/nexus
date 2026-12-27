import { locale, t } from '../i18n'
import { socketId } from './echo'

export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

const MESSAGES: Record<number, string> = {
  401: t('Ta session a expiré. Reconnecte-toi.'),
  403: t("Tu n'as pas accès à cette action."),
  404: t('Cet élément est introuvable.'),
  413: t('Les fichiers sont trop lourds.'),
  503: t("L'e-mail n'a pas pu être envoyé. Réessaie dans quelques minutes."),
  429: t('Trop de demandes à la suite. Attends une minute, puis réessaie.'),
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (handler: () => void) => {
  onUnauthorized = handler
}

const csrfToken = () => {
  const cookie = document.cookie.split('; ').find((part) => part.startsWith('XSRF-TOKEN='))
  return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : null
}

async function request<T>(method: string, path: string, body?: unknown, isRetry = false): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': locale }

  let response: Response
  try {
    if (method !== 'GET') {
      if (!csrfToken()) await fetch('/sanctum/csrf-cookie', { credentials: 'include' })
      headers['X-XSRF-TOKEN'] = csrfToken() ?? ''
      // Permet au serveur de ne pas renvoyer l'événement à l'onglet qui vient d'agir.
      const socket = socketId()
      if (socket) headers['X-Socket-ID'] = socket
    }
    if (body !== undefined && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'

    response = await fetch(`/api${path}`, {
      method,
      headers,
      credentials: 'include',
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, t('Le serveur est injoignable. Vérifie ta connexion, puis réessaie.'))
  }

  // Jeton de sécurité périmé : on en demande un nouveau et on réessaie une seule fois.
  if (response.status === 419 && !isRetry) {
    await fetch('/sanctum/csrf-cookie', { credentials: 'include' })
    return request(method, path, body, true)
  }

  if (response.status === 204) return undefined as T
  const data = await response.json().catch(() => null)

  if (!response.ok) {
    if (response.status === 401) onUnauthorized()
    const errors: Record<string, string[]> = data?.errors ?? {}
    const fields = Object.fromEntries(Object.entries(errors).map(([key, messages]) => [key, messages[0]]))
    throw new ApiError(
      response.status,
      Object.values(fields)[0] ??
        (response.status === 503 ? data?.message : undefined) ??
        MESSAGES[response.status] ??
        t('Le serveur a rencontré un problème. Réessaie dans un instant.'),
      fields,
    )
  }

  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  delete: <T>(path: string, body?: unknown) => request<T>('DELETE', path, body),
}
