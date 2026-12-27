import { t } from '../i18n'
import { useMutation } from '@tanstack/react-query'
import { useRef, type ReactNode } from 'react'
import { api } from '../lib/api'
import { shrinkImage } from '../lib/images'
import { notifyError } from '../stores/ui'
import { Button } from './ui'

/** Choisit une photo, la réduit, puis l'envoie à l'adresse donnée. */
export function PhotoButton<T>({ url, onSaved, children }: { url: string; onSaved: (result: T) => void; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const upload = useMutation({
    mutationFn: async (original: File) => {
      // Une photo de téléphone est bien trop grande pour un avatar.
      const file = await shrinkImage(original, 640, 150 * 1024)
      if (file.size > 2 * 1024 * 1024) throw new Error(t('Choisis une photo de moins de 2 Mo.'))
      const form = new FormData()
      form.append('avatar', file)
      return api.post<T>(url, form)
    },
    onSuccess: onSaved,
    onError: notifyError,
  })

  return (
    <>
      <Button variant="quiet" busy={upload.isPending} onClick={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) upload.mutate(file)
        }}
      />
    </>
  )
}
