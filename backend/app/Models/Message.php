<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

#[Fillable(['conversation_id', 'user_id', 'reply_to_id', 'type', 'body', 'client_id', 'edited_at', 'deleted_at', 'forwarded', 'expires_at'])]
class Message extends Model
{
    public const TEXT = 'text';

    public const SYSTEM = 'system';

    public const ALIVE = 'alive';

    public const MAX_LENGTH = 4000;

    /** Relations nécessaires à MessageResource. */
    public const DISPLAY = ['user', 'attachments', 'reactions', 'replyTo.user', 'replyTo.attachments', 'poll.options.voters', 'mentions', 'linkPreview'];

    protected $attributes = [
        'type' => self::TEXT,
        'body' => null,
        'client_id' => null,
        'reply_to_id' => null,
        'edited_at' => null,
        'deleted_at' => null,
        'forwarded' => false,
        'expires_at' => null,
    ];

    /** Un message éphémère arrivé à son terme n'existe plus pour personne, même avant son effacement réel. */
    protected static function booted(): void
    {
        static::addGlobalScope(self::ALIVE, fn (Builder $query) => $query->where(fn (Builder $query) => $query
            ->whereNull('messages.expires_at')
            ->orWhere('messages.expires_at', '>', now())));
    }

    protected function casts(): array
    {
        return ['edited_at' => 'datetime', 'deleted_at' => 'datetime', 'expires_at' => 'datetime', 'forwarded' => 'boolean'];
    }

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(Conversation::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function replyTo(): BelongsTo
    {
        return $this->belongsTo(self::class, 'reply_to_id');
    }

    public function attachments(): HasMany
    {
        return $this->hasMany(Attachment::class)->orderBy('id');
    }

    public function reactions(): HasMany
    {
        return $this->hasMany(Reaction::class)->orderBy('id');
    }

    public function poll(): HasOne
    {
        return $this->hasOne(Poll::class);
    }

    public function linkPreview(): HasOne
    {
        return $this->hasOne(LinkPreview::class);
    }

    /** Personnes citées avec « @pseudo ». */
    public function mentions(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'mentions')->withPivot('username');
    }

    /** Un message supprimé garde sa place dans la discussion, mais plus son contenu. */
    public function isDeleted(): bool
    {
        return $this->deleted_at !== null;
    }
}
