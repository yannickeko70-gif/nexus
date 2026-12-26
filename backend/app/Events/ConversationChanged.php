<?php

namespace App\Events;

/** Nom, membres ou rôles modifiés : l'interface recharge la conversation. */
class ConversationChanged extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'conversation.changed';
    }
}
