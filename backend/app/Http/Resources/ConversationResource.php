<?php

namespace App\Http\Resources;

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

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
            'description' => $this->description,
            'avatar_url' => $this->avatar_path
                ? "/api/conversations/{$this->id}/avatar?v=".substr(md5($this->avatar_path), 0, 8)
                : null,
            'members' => $this->members->map(fn (User $user) => [
                ...(new UserResource($user))->resolve($request),
                'role' => $user->pivot->role,
                'last_read_message_id' => $this->showsRead($user, $request->user()) ? $user->pivot->last_read_message_id : null,
                'read_receipts' => $this->showsRead($user, $request->user()),
                'last_delivered_message_id' => $user->pivot->last_delivered_message_id,
            ])->all(),
            'last_message' => $this->lastMessage ? (new MessageResource($this->lastMessage))->resolve($request) : null,
            'pinned_message' => $this->pinnedMessage && ! $this->pinnedMessage->isDeleted() ? (new MessageResource($this->pinnedMessage))->resolve($request) : null,
            'message_ttl' => $this->message_ttl,
            'invite_token' => $this->pivot->role === 'admin' ? $this->invite_token : null,
            'theme' => $this->pivot->theme,
            'wallpaper' => $this->pivot->wallpaper,
            'pinned' => $this->pivot->pinned_at !== null,
            'muted' => $this->pivot->muted_until !== null && Carbon::parse($this->pivot->muted_until)->isFuture(),
            'write_block' => $this->writeBlock($request->user()),
            'unread_count' => (int) $this->unread_count,
            'mentioned' => (bool) $this->unread_mentions,
            'last_message_at' => $this->last_message_at->toISOString(),
        ];
    }

    /** Qui masque ses confirmations de lecture ne voit pas non plus celles des autres. */
    private function showsRead(User $member, User $me): bool
    {
        return $member->is($me) || (! $member->hide_read && ! $me->hide_read);
    }

    /** Pourquoi on ne peut pas écrire ici. On ne dit jamais à une personne qu'elle a été bloquée. */
    private function writeBlock(User $me): ?string
    {
        $other = $this->resource->otherMember($me);

        return match (true) {
            $this->isGroup() || ($other && $me->canTalkTo($other)) => null,
            $other && $me->hasBlocked($other) => 'blocked_by_me',
            default => 'unavailable',
        };
    }
}
