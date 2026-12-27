<?php

namespace App\Policies;

use App\Models\Conversation;
use App\Models\User;

class ConversationPolicy
{
    public function view(User $user, Conversation $conversation): bool
    {
        return $conversation->hasMember($user);
    }

    /** Écrire, réagir ou modifier : refusé si l'une des deux personnes a bloqué l'autre. */
    public function write(User $user, Conversation $conversation): bool
    {
        if (! $conversation->hasMember($user)) {
            return false;
        }
        $other = $conversation->otherMember($user);

        return $conversation->isGroup() || ($other && $user->canTalkTo($other));
    }

    public function manage(User $user, Conversation $conversation): bool
    {
        return $conversation->isGroup() && $conversation->hasAdmin($user);
    }

    /** Épingler un message ou régler les messages éphémères : les deux personnes en privé, les administrateurs dans un groupe. */
    public function organize(User $user, Conversation $conversation): bool
    {
        return $conversation->isGroup() ? $conversation->hasAdmin($user) : $this->write($user, $conversation);
    }

    public function leave(User $user, Conversation $conversation): bool
    {
        return $conversation->isGroup() && $conversation->hasMember($user);
    }
}
