<?php

namespace App\Http\Resources;

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Conversation */
class ConversationResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'type' => $this->type,
            'name' => $this->name,
            'members' => $this->members->map(fn (User $user) => [
                ...(new UserResource($user))->resolve($request),
                'role' => $user->pivot->role,
                'last_read_message_id' => $user->pivot->last_read_message_id,
            ])->all(),
            'last_message' => $this->lastMessage ? (new MessageResource($this->lastMessage))->resolve($request) : null,
            'unread_count' => (int) $this->unread_count,
            'last_message_at' => $this->last_message_at->toISOString(),
        ];
    }
}
