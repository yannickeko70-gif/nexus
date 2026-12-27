import type { FormEvent } from 'react'
import { ApiError } from './api'

/** Erreurs rangées par champ, à afficher sous chacun. */
export const fieldErrors = (error: Error | null) => (error instanceof ApiError ? error.fields : {})

/** Erreur qui ne concerne aucun champ en particulier. */
export const formError = (error: Error | null) => (error && Object.keys(fieldErrors(error)).length === 0 ? error.message : null)

export const submitForm = (send: (values: object) => void) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault()
  send(Object.fromEntries(new FormData(event.currentTarget)))
}
