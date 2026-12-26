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

    public function manage(User $user, Conversation $conversation): bool
    {
        return $conversation->isGroup() && $conversation->hasAdmin($user);
    }

    public function leave(User $user, Conversation $conversation): bool
    {
        return $conversation->isGroup() && $conversation->hasMember($user);
    }
}
