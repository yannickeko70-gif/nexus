<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['type', 'name', 'direct_key', 'created_by', 'last_message_at', 'avatar_path', 'description', 'invite_token', 'pinned_message_id', 'message_ttl'])]
class Conversation extends Model
{
    public const DIRECT = 'direct';

    public const GROUP = 'group';

    public const MAX_MEMBERS = 100;

    /** Réglages et progression de chaque membre. */
    public const PIVOT = ['role', 'last_read_message_id', 'last_delivered_message_id', 'pinned_at', 'muted_until', 'theme', 'wallpaper'];

    /** Couleurs et fonds au choix. Le détail des couleurs est dans l'interface. */
    public const THEMES = ['coral', 'forest', 'violet', 'rose', 'amber', 'graphite'];

    public const WALLPAPERS = ['dots', 'grid', 'waves', 'glow'];

    /** Durées possibles des messages éphémères, en secondes. */
    public const TTLS = [86400 => '24 heures', 604800 => '7 jours'];

    protected $attributes = ['avatar_path' => null, 'description' => null, 'invite_token' => null, 'pinned_message_id' => null, 'message_ttl' => null];

    protected function casts(): array
    {
        return ['last_message_at' => 'datetime'];
    }

    public function members(): BelongsToMany
    {
        return $this->belongsToMany(User::class)
            ->withPivot(self::PIVOT)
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

    public function pinnedMessage(): BelongsTo
    {
        return $this->belongsTo(Message::class, 'pinned_message_id');
    }

    public function isGroup(): bool
    {
        return $this->type === self::GROUP;
    }

    /** L'autre personne d'une conversation privée. */
    public function otherMember(User $user): ?User
    {
        return $this->isGroup() ? null : $this->loadMissing('members')->members->firstWhere('id', '!=', $user->id);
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
