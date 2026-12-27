<?php

namespace App\Events;

/** Un appareil a été déconnecté à distance : chacun vérifie s'il est encore connecté. */
class SessionsRevoked extends ChatEvent
{
    public function broadcastAs(): string
    {
        return 'sessions.revoked';
    }
}
