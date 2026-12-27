<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable(['message_id', 'path', 'name', 'mime', 'size', 'width', 'height', 'duration', 'waveform'])]
class Attachment extends Model
{
    public const MAX_FILES = 5;

    /** Total par message. Vercel refuse les requêtes de plus de 4,5 Mo. */
    public const MAX_KILOBYTES = 4096;

    /** Le SVG est exclu volontairement : il peut contenir du JavaScript. */
    public const EXTENSIONS = [
        'jpg', 'jpeg', 'png', 'gif', 'webp',
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'txt', 'csv',
        'zip', 'mp3', 'm4a', 'wav', 'ogg', 'oga', 'weba', 'mp4', 'webm',
    ];

    public const INLINE_IMAGES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

    /** Durée maximale d'un message vocal, en secondes. */
    public const MAX_VOICE_SECONDS = 300;

    protected $attributes = ['duration' => null, 'waveform' => null];

    protected function casts(): array
    {
        return ['waveform' => 'array'];
    }

    public function isVoice(): bool
    {
        return $this->duration !== null;
    }

    public function message(): BelongsTo
    {
        return $this->belongsTo(Message::class);
    }

    public function isImage(): bool
    {
        return in_array($this->mime, self::INLINE_IMAGES, true);
    }
}
