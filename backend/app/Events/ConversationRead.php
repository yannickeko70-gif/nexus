<?php

namespace App\Events;

/** Une personne a lu jusqu'à un message donné. */
class ConversationRead extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'conversation.read';
    }
}
