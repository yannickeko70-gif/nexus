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
        $config = config('services.webpush');
        if (! $config['public_key'] || ! $config['private_key']) {
            return;
        }

        try {
            $subscriptions = $this->subscriptions($message);
            if ($subscriptions->isEmpty()) {
                return;
            }

            $push = new WebPush($config['public_key'], $config['private_key'], $config['contact']);
            $payload = json_encode($this->content($message), JSON_UNESCAPED_UNICODE);
            $requests = $subscriptions->map(fn (PushSubscription $device) => [
                $device, $push->prepare($device->endpoint, $device->public_key, $device->auth_token, $payload),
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
            ->where(fn ($query) => $query->whereNull('conversation_user.muted_until')->orWhere('conversation_user.muted_until', '<', now()))
            ->whereDoesntHave('blocked', fn ($query) => $query->whereKey($message->user_id))
            ->pluck('users.id');

        return PushSubscription::whereIn('user_id', $recipients)->get();
    }

    /** @return array<string, mixed> */
    private function content(Message $message): array
    {
        $conversation = $message->conversation;

        return [
            'title' => $conversation->isGroup() ? "{$message->user->name} · {$conversation->name}" : $message->user->name,
            'body' => $this->preview($message),
            'conversation_id' => $conversation->id,
        ];
    }

    private function preview(Message $message): string
    {
        $files = $message->attachments;

        return match (true) {
            $message->body !== null => Str::limit($message->body, 180),
            $files->contains(fn (Attachment $file) => $file->isVoice()) => 'Message vocal',
            $files->every(fn (Attachment $file) => $file->isImage()) => $files->count() > 1 ? "{$files->count()} photos" : 'Photo',
            default => $files->count() > 1 ? "{$files->count()} fichiers" : $files->first()->name,
        };
    }
}
