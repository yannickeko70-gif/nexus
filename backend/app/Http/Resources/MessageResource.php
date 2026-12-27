<?php

namespace App\Http\Resources;

use App\Models\Attachment;
use App\Models\Message;
use App\Models\PollOption;
use App\Models\User;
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
            'poll' => $this->poll ? [
                'multiple' => $this->poll->multiple,
                'closed' => $this->poll->closed_at !== null,
                'options' => $this->poll->options->map(fn (PollOption $option) => [
                    'id' => $option->id,
                    'text' => $option->text,
                    'user_ids' => $option->voters->pluck('id')->all(),
                ])->all(),
            ] : null,
            'mentions' => $this->mentions->map(fn (User $user) => ['id' => $user->id, 'username' => $user->pivot->username])->all(),
            'link_preview' => $this->linkPreview ? [
                ...$this->linkPreview->only(['url', 'site', 'title', 'description']),
                'image_url' => $this->linkPreview->image_path ? "/api/messages/{$this->id}/preview-image" : null,
            ] : null,
            'expires_at' => $this->expires_at?->toISOString(),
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
