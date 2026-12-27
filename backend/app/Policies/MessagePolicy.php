<?php

namespace App\Policies;

use App\Models\Message;
use App\Models\User;

class MessagePolicy
{
    public function update(User $user, Message $message): bool
    {
        return $message->user_id === $user->id && ! $message->poll()->exists() && $this->react($user, $message);
    }

    public function vote(User $user, Message $message): bool
    {
        return $message->poll()->exists() && $this->react($user, $message);
    }

    public function closePoll(User $user, Message $message): bool
    {
        return $message->user_id === $user->id && $this->vote($user, $message);
    }

    public function pin(User $user, Message $message): bool
    {
        return $this->isActive($user, $message) && $user->can('organize', $message->conversation);
    }

    /** L'auteur, ou un administrateur du groupe. */
    public function delete(User $user, Message $message): bool
    {
        return $this->isActive($user, $message)
            && ($message->user_id === $user->id
                || ($message->conversation->isGroup() && $message->conversation->hasAdmin($user)));
    }

    /** Marquer : il suffit de voir le message. */
    public function star(User $user, Message $message): bool
    {
        return $this->isActive($user, $message);
    }

    public function forward(User $user, Message $message): bool
    {
        return ! $message->poll()->exists() && $this->isActive($user, $message);
    }

    public function react(User $user, Message $message): bool
    {
        return $this->isActive($user, $message) && $user->can('write', $message->conversation);
    }

    /** Agir sur un message demande d'être encore membre de la conversation. */
    private function isActive(User $user, Message $message): bool
    {
        return $message->type === Message::TEXT
            && ! $message->isDeleted()
            && $message->conversation->hasMember($user);
    }
}
