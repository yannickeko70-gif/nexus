<?php

namespace App\Events;

/** Le destinataire n'a plus accès à la conversation. */
class ConversationRemoved extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'conversation.removed';
    }
}
