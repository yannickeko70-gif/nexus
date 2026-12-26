<?php

namespace App\Events;

/** Message modifié, supprimé, ou réactions changées. */
class MessageUpdated extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'message.updated';
    }
}
