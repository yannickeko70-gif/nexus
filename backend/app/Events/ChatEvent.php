<?php

namespace App\Events;

use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcastNow;
use Illuminate\Contracts\Broadcasting\ShouldRescue;
use Illuminate\Foundation\Events\Dispatchable;

/**
 * Événement envoyé sur le canal privé de chaque destinataire (« user.{id} »).
 *
 * Un seul abonnement par personne suffit ainsi pour toutes ses conversations, y compris les nouvelles.
 * ShouldRescue : si le temps réel est en panne, l'erreur est notée dans les logs et le message reste enregistré.
 */
abstract class ChatEvent implements ShouldBroadcastNow, ShouldRescue
{
    use Dispatchable, InteractsWithSockets;

    /** Pusher refuse les événements de plus de 10 Ko. */
    private const MAX_BYTES = 9000;

    /**
     * @param  array<int, int>  $recipients
     * @param  array<string, mixed>  $payload
     */
    public function __construct(public array $recipients, public array $payload) {}

    /** @return array<int, PrivateChannel> */
    public function broadcastOn(): array
    {
        return array_map(fn (int $id) => new PrivateChannel("user.$id"), $this->recipients);
    }

    /** @return array<string, mixed> */
    public function broadcastWith(): array
    {
        $message = $this->payload['message'] ?? null;

        // Message trop long : on n'envoie que sa référence, l'interface va le chercher.
        if ($message && strlen(json_encode($this->payload)) > self::MAX_BYTES) {
            return ['message_id' => $message['id']];
        }

        return $this->payload;
    }

    public function broadcastWhen(): bool
    {
        return $this->recipients !== [];
    }
}
