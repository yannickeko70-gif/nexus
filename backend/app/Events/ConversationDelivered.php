<?php

namespace App\Events;

/** Une personne a reçu les messages jusqu'à un message donné. */
class ConversationDelivered extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'conversation.delivered';
    }
}
