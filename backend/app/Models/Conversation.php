<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['type', 'name', 'direct_key', 'created_by', 'last_message_at'])]
class Conversation extends Model
{
    public const DIRECT = 'direct';

    public const GROUP = 'group';

    public const MAX_MEMBERS = 100;

    protected function casts(): array
    {
        return ['last_message_at' => 'datetime'];
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class)
            ->withPivot(['role', 'last_read_message_id'])
            ->withTimestamps()
            ->orderBy('conversation_user.id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(Message::class);
    }

    public function lastMessage(): HasOne
    {
        return $this->hasOne(Message::class)->latestOfMany();
    }

    public function isGroup(): bool
    {
        return $this->type === self::GROUP;
    }

    public function hasMember(User $user): bool
    {
        return $this->members()->whereKey($user->id)->exists();
    }

    public function hasAdmin(User $user): bool
    {
        return $this->members()->whereKey($user->id)->wherePivot('role', 'admin')->exists();
    }

    /** @return array<int, int> */
    public function memberIds(): array
    {
        return $this->members()->pluck('users.id')->all();
    }
}
