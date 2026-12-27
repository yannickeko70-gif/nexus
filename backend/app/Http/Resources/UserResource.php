<?php

namespace App\Http\Resources;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * Ce que les autres voient d'une personne. L'e-mail n'y figure jamais.
 *
 * @mixin User
 */
class UserResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'username' => $this->username,
            'bio' => $this->bio,
            'avatar_url' => $this->avatar_path
                ? "/api/users/{$this->id}/avatar?v=".substr(md5($this->avatar_path), 0, 8)
                : null,
            'is_demo' => $this->kind !== User::MEMBER,
            'last_seen_at' => $this->hide_last_seen ? null : $this->last_seen_at?->toISOString(),
        ];
    }
}
