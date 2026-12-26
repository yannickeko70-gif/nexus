<?php

namespace App\Events;

/** Nouveau message dans une conversation. */
class MessageCreated extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'message.created';
    }
}
