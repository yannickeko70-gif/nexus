import { t } from '../../i18n'
import { useMutation } from '@tanstack/react-query'
import { Button } from '../../components/ui'
import { api } from '../../lib/api'
import { refreshConversation } from '../../lib/cache'
import { otherMember } from '../../lib/format'
import type { Conversation } from '../../lib/types'
import { notifyError } from '../../stores/ui'

/** Remplace la zone de saisie quand on ne peut pas écrire. */
export function WriteBlocked({ conversation, meId }: { conversation: Conversation; meId: number }) {
  const other = otherMember(conversation, meId)
  const unblock = useMutation({
    mutationFn: () => api.delete(`/users/${other!.id}/block`),
    onSuccess: () => refreshConversation(conversation.id),
    onError: notifyError,
  })

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-line bg-surface px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-[15px]">
      {conversation.write_block === 'blocked_by_me' && other ? (
        <>
          <p>{t('Tu as bloqué {0}.', other.name)}</p>
          <Button variant="quiet" busy={unblock.isPending} onClick={() => unblock.mutate()}>
            {t('Débloquer')}
          </Button>
        </>
      ) : (
        <p className="py-2 text-muted">
          {other?.is_demo ? t('Ce contact fictif ne répond que dans la démo.') : t('Tu ne peux pas écrire à cette personne pour le moment.')}
        </p>
      )}
    </div>
  )
}
