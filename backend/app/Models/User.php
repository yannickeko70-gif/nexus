<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

#[Fillable(['name', 'username', 'email', 'password', 'bio', 'avatar_path', 'last_seen_at', 'kind', 'hide_last_seen', 'hide_read'])]
#[Hidden(['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, Notifiable;

    public const MEMBER = 'member';

    /** Visiteur de la démo : compte temporaire, qui ne parle qu'aux contacts fictifs. */
    public const GUEST = 'guest';

    /** Contact fictif de la démo : personne ne peut s'y connecter. */
    public const BOT = 'bot';

    protected $attributes = ['kind' => self::MEMBER, 'hide_last_seen' => false, 'hide_read' => false, 'bio' => null, 'avatar_path' => null, 'last_seen_at' => null,
        'two_factor_secret' => null, 'two_factor_confirmed_at' => null, 'two_factor_recovery' => null, 'two_factor_last_step' => null];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_seen_at' => 'datetime',
            'password' => 'hashed',
            'hide_last_seen' => 'boolean',
            'hide_read' => 'boolean',
            'two_factor_secret' => 'encrypted',
            'two_factor_confirmed_at' => 'datetime',
            'two_factor_recovery' => 'array',
            'two_factor_last_step' => 'integer',
        ];
    }

    public function conversations(): BelongsToMany
    {
        return $this->belongsToMany(Conversation::class)->withPivot(Conversation::PIVOT)->withTimestamps();
    }

    /** Personnes que j'ai bloquées. */
    public function blocked(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'blocks', 'blocker_id', 'blocked_id')->withTimestamps();
    }

    /** Personnes qui m'ont bloqué. */
    public function blockers(): BelongsToMany
    {
        return $this->belongsToMany(self::class, 'blocks', 'blocked_id', 'blocker_id')->withTimestamps();
    }

    public function pushSubscriptions(): HasMany
    {
        return $this->hasMany(PushSubscription::class);
    }

    /** Messages marqués comme importants. Personne d'autre ne les voit. */
    public function starred(): BelongsToMany
    {
        return $this->belongsToMany(Message::class, 'stars')->withTimestamps();
    }

    public function hasTwoFactor(): bool
    {
        return $this->two_factor_confirmed_at !== null;
    }

    public function hasBlocked(self $other): bool
    {
        return $this->loadMissing('blocked')->blocked->contains($other);
    }

    public function canTalkTo(self $other): bool
    {
        return in_array($other->kind, $this->contactKinds(), true)
            && ! $this->hasBlocked($other)
            && ! $this->loadMissing('blockers')->blockers->contains($other);
    }

    /**
     * La démo est isolée : un visiteur anonyme ne peut jamais écrire à un vrai compte.
     *
     * @return array<int, string>
     */
    public function contactKinds(): array
    {
        return match ($this->kind) {
            self::GUEST => [self::BOT],
            self::BOT => [self::GUEST],
            default => [self::MEMBER],
        };
    }
}
