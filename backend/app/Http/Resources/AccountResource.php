<?php

namespace App\Http\Resources;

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
