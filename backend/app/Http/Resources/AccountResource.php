<?php

namespace App\Http\Resources;

use App\Models\User;
use App\Services\WebPush;
use Illuminate\Http\Request;

/** Le compte vu par son propriétaire. */
class AccountResource extends UserResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            ...parent::toArray($request),
            'email' => $this->email,
            'hide_last_seen' => $this->hide_last_seen,
            'hide_read' => $this->hide_read,
            'two_factor' => $this->resource->hasTwoFactor(),
            'is_guest' => $this->kind === User::GUEST,
            'push_key' => $this->kind === User::MEMBER ? WebPush::fromConfig()?->publicKey() : null,
            'realtime' => $this->realtime(),
        ];
    }

    /**
     * Où l'interface doit se connecter pour le temps réel. Rien de secret : cette clé est publique.
     *
     * @return array<string, mixed>
     */
    private function realtime(): array
    {
        $driver = config('broadcasting.default');
        $connection = config("broadcasting.connections.$driver", []);

        return [
            'driver' => $driver,
            'key' => $connection['key'] ?? null,
            'cluster' => $connection['options']['cluster'] ?? null,
            'host' => $connection['public_host'] ?? null,
            'port' => $connection['options']['port'] ?? null,
            'scheme' => $connection['options']['scheme'] ?? null,
        ];
    }
}
