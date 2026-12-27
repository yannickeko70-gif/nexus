<?php

namespace App\Http\Resources;

use App\Models\Attachment;
use App\Models\Message;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Message */
class MessageResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'conversation_id' => $this->conversation_id,
            'client_id' => $this->client_id,
            'type' => $this->type,
            'body' => $this->body,
            'user' => (new UserResource($this->user))->resolve(),
            'reply_to' => $this->replyTo ? [
                'id' => $this->replyTo->id,
                'body' => $this->replyTo->body === null ? null : mb_substr($this->replyTo->body, 0, 160),
                'user_name' => $this->replyTo->user->name,
                'has_attachments' => $this->replyTo->attachments->isNotEmpty(),
                'is_voice' => $this->replyTo->attachments->contains(fn (Attachment $file) => $file->isVoice()),
                'deleted' => $this->replyTo->isDeleted(),
            ] : null,
            'attachments' => $this->attachments->map(self::attachment(...))->all(),
            'reactions' => $this->reactions->groupBy('emoji')->map(fn ($group, $emoji) => [
                'emoji' => $emoji,
                'user_ids' => $group->pluck('user_id')->all(),
            ])->values()->all(),
            'forwarded' => $this->forwarded,
            'edited_at' => $this->edited_at?->toISOString(),
            'deleted' => $this->isDeleted(),
            'created_at' => $this->created_at->toISOString(),
        ];
    }

    /** @return array<string, mixed> */
    public static function attachment(Attachment $file): array
    {
        return [
            'id' => $file->id,
            'name' => $file->name,
            'mime' => $file->mime,
            'size' => $file->size,
            'width' => $file->width,
            'height' => $file->height,
            'is_image' => $file->isImage(),
            'voice' => $file->isVoice() ? ['duration' => $file->duration, 'waveform' => $file->waveform ?? []] : null,
            'url' => "/api/attachments/{$file->id}",
        ];
    }
}
