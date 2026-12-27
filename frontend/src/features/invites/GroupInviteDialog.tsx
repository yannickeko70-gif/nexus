import { t } from '../../i18n'
import { faLink, faLinkSlash, faRotate } from '@fortawesome/free-solid-svg-icons'
import { useMutation } from '@tanstack/react-query'
import { Icon } from '../../components/Icon'
import { ShareLink } from '../../components/ShareLink'
import { Button, Dialog } from '../../components/ui'
import { api } from '../../lib/api'
import { putConversation } from '../../lib/cache'
import { groupLink } from '../../lib/invites'
import type { Conversation } from '../../lib/types'
import { notify, notifyError } from '../../stores/ui'

export function GroupInviteDialog({ conversation, onClose }: { conversation: Conversation; onClose: () => void }) {
  const url = `/conversations/${conversation.id}/invite`
  const token = conversation.invite_token
  const renew = useMutation({
    mutationFn: () => api.post<Conversation>(url),
    onSuccess: (updated) => {
      putConversation(updated)
      if (token) notify(t("Nouveau lien créé. L'ancien ne marche plus."), 'success')
    },
    onError: notifyError,
  })
  const remove = useMutation({ mutationFn: () => api.delete<Conversation>(url), onSuccess: putConversation, onError: notifyError })
  const busy = renew.isPending || remove.isPending

  return (
    <Dialog title={t('Inviter dans le groupe')} onClose={onClose}>
      {token ? (
        <>
          <p className="mb-5 text-center text-muted">{t('Toute personne qui a ce lien peut rejoindre « {0} ».', conversation.name ?? '')}</p>
          <ShareLink url={groupLink(token)} title={t('Rejoins « {0} » sur Nexus', conversation.name ?? '')} />
          <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 border-t border-line pt-3 text-sm font-semibold">
            <button
              type="button"
              disabled={busy}
              onClick={() => renew.mutate()}
              className="flex min-h-10 items-center gap-2 text-muted hover:text-ink"
            >
              <Icon icon={faRotate} size={14} /> {t('Changer le lien')}
            </button>
            <button type="button" disabled={busy} onClick={() => remove.mutate()} className="flex min-h-10 items-center gap-2 text-danger">
              <Icon icon={faLinkSlash} size={14} /> {t('Désactiver')}
            </button>
          </div>
        </>
      ) : (
        <div className="space-y-5">
          <p className="text-muted">
            {t(
              'Crée un lien et son QR code : tes proches rejoignent le groupe sans que tu aies à les ajouter un par un. Tu pourras le désactiver quand tu veux.',
            )}
          </p>
          <Button className="w-full" busy={busy} onClick={() => renew.mutate()}>
            <Icon icon={faLink} size={16} /> {t('Créer le lien')}
          </Button>
        </div>
      )}
    </Dialog>
  )
}
