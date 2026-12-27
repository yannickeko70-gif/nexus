<?php

namespace App\Services;

use App\Models\Attachment;
use App\Models\Message;
use App\Models\PushSubscription;
use App\Models\User;
use Illuminate\Http\Client\Pool;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Throwable;

class PushService
{
    /** Prévient les appareils des autres membres. Une panne ici ne doit jamais empêcher l'envoi du message. */
    public function messageSent(Message $message): void
    {
        try {
            $push = WebPush::fromConfig();
            if (! $push) {
                return;
            }

            $subscriptions = $this->subscriptions($message);
            if ($subscriptions->isEmpty()) {
                return;
            }

            $mentioned = $message->mentions->modelKeys();
            $requests = $subscriptions->map(fn (PushSubscription $device) => [
                $device, $push->prepare($device->endpoint, $device->public_key, $device->auth_token, json_encode(
                    $this->content($message, in_array($device->user_id, $mentioned, true), $device->locale),
                    JSON_UNESCAPED_UNICODE,
                )),
            ]);

            $responses = Http::pool(fn (Pool $pool) => $requests->map(fn (array $request) => $pool
                ->as((string) $request[0]->id)
                ->timeout(4)
                ->withHeaders($request[1]['headers'])
                ->withBody($request[1]['body'], 'application/octet-stream')
                ->post($request[0]->endpoint))->all());

            // 404 ou 410 : l'appareil a retiré son autorisation.
            $gone = collect($responses)
                ->filter(fn ($response) => $response instanceof Response && in_array($response->status(), [404, 410], true))
                ->keys();
            PushSubscription::whereKey($gone)->delete();
        } catch (Throwable $error) {
            report($error);
        }
    }

    private function subscriptions(Message $message)
    {
        $recipients = $message->conversation->members()
            ->where('users.id', '!=', $message->user_id)
            ->where('users.kind', User::MEMBER)
            // La sourdine n'arrête pas les mentions.
            ->where(fn ($query) => $query
                ->whereNull('conversation_user.muted_until')
                ->orWhere('conversation_user.muted_until', '<', now())
                ->orWhereIn('users.id', $message->mentions->modelKeys()))
            ->whereDoesntHave('blocked', fn ($query) => $query->whereKey($message->user_id))
            ->pluck('users.id');

        return PushSubscription::whereIn('user_id', $recipients)->get();
    }

    /** @return array<string, mixed> */
    private function content(Message $message, bool $mentioned, string $locale): array
    {
        $conversation = $message->conversation;

        $author = $mentioned ? __(":name t'a mentionné", ['name' => $message->user->name], $locale) : $message->user->name;

        return [
            'title' => $conversation->isGroup() ? "$author · {$conversation->name}" : $author,
            'body' => $this->preview($message, $locale),
            'conversation_id' => $conversation->id,
        ];
    }

    private function preview(Message $message, string $locale): string
    {
        $files = $message->attachments;

        return match (true) {
            $message->poll !== null => Str::limit(__('Sondage : :question', ['question' => $message->body], $locale), 180),
            $message->body !== null => Str::limit($message->body, 180),
            $files->contains(fn (Attachment $file) => $file->isVoice()) => __('Message vocal', [], $locale),
            $files->every(fn (Attachment $file) => $file->isImage()) => $files->count() > 1 ? __(':count photos', ['count' => $files->count()], $locale) : __('Photo', [], $locale),
            default => $files->count() > 1 ? __(':count fichiers', ['count' => $files->count()], $locale) : $files->first()->name,
        };
    }
}
