<?php

namespace App\Services;

use App\Events\MessageCreated;
use App\Events\MessageUpdated;
use App\Http\Resources\MessageResource;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\LinkPreview;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class MessageService
{
    public function __construct(private PushService $push, private LinkPreviewService $previews) {}

    /** Va chercher l'aperçu du lien, après l'envoi : un site lent ne doit pas retarder le message. */
    public function addPreview(Message $message): Message
    {
        if (! $message->linkPreview()->exists() && $this->previews->create($message)) {
            $this->updated($message);
        }

        return $message;
    }

    /** Efface pour de bon les messages éphémères arrivés à leur terme, et leurs fichiers. */
    public function purgeExpired(): void
    {
        $ids = Message::withoutGlobalScope(Message::ALIVE)->where('expires_at', '<=', now())->limit(200)->pluck('id');
        if ($ids->isEmpty()) {
            return;
        }

        $paths = [
            ...Attachment::whereIn('message_id', $ids)->pluck('path'),
            ...LinkPreview::whereIn('message_id', $ids)->whereNotNull('image_path')->pluck('image_path'),
        ];
        Conversation::whereIn('pinned_message_id', $ids)->update(['pinned_message_id' => null]);
        Message::withoutGlobalScope(Message::ALIVE)->whereKey($ids)->delete();
        Storage::delete($paths);
    }

    /**
     * @param  array{body?: ?string, client_id?: ?string, reply_to_id?: ?int, poll?: array{options: array<int, string>, multiple: bool}, voice?: ?array{duration: int, waveform?: array<int, int>}}  $data
     * @param  array<int, UploadedFile>  $files
     */
    public function send(Conversation $conversation, User $author, array $data, array $files = []): Message
    {
        if ($existing = $this->alreadySent($author, $data['client_id'] ?? null)) {
            return $existing;
        }

        $paths = [];

        try {
            $message = DB::transaction(function () use ($conversation, $author, $data, $files, &$paths) {
                $message = $conversation->messages()->create([
                    'user_id' => $author->id,
                    'body' => $data['body'] ?? null,
                    'client_id' => $data['client_id'] ?? null,
                    'reply_to_id' => $data['reply_to_id'] ?? null,
                    'expires_at' => $this->expiry($conversation),
                ]);

                if (isset($data['poll'])) {
                    $poll = $message->poll()->create(['multiple' => $data['poll']['multiple']]);
                    $poll->options()->createMany(array_map(fn (string $text) => ['text' => $text], $data['poll']['options']));
                }

                foreach ($files as $file) {
                    $paths[] = $path = $file->store("attachments/{$conversation->id}");
                    $mime = $file->getMimeType() ?? 'application/octet-stream';
                    [$width, $height] = in_array($mime, Attachment::INLINE_IMAGES, true)
                        ? (@getimagesize($file->getRealPath()) ?: [null, null])
                        : [null, null];

                    $message->attachments()->create([
                        'path' => $path,
                        'name' => mb_substr($file->getClientOriginalName(), -200),
                        'mime' => $mime,
                        'size' => $file->getSize(),
                        'width' => $width,
                        'height' => $height,
                        'duration' => $data['voice']['duration'] ?? null,
                        'waveform' => array_map(intval(...), $data['voice']['waveform'] ?? []) ?: null,
                    ]);
                }

                $this->syncMentions($conversation, $message);
                $this->touch($conversation, $message);

                return $message;
            });
        } catch (Throwable $error) {
            Storage::delete($paths);

            // Deux envois identiques au même instant : le premier a gagné, on renvoie son message.
            return $this->alreadySent($author, $data['client_id'] ?? null) ?? throw $error;
        }

        $this->publish($conversation, $message);

        return $message;
    }

    /** Copie un message, fichiers compris, dans une autre conversation. */
    public function forward(Message $source, Conversation $conversation, User $author): Message
    {
        $paths = [];

        try {
            $message = DB::transaction(function () use ($source, $conversation, $author, &$paths) {
                $message = $conversation->messages()->create([
                    'user_id' => $author->id,
                    'body' => $source->body,
                    'forwarded' => true,
                    'expires_at' => $this->expiry($conversation),
                ]);

                foreach ($source->attachments as $file) {
                    // Une vraie copie : supprimer l'original ne doit pas casser le message transféré.
                    $paths[] = $path = "attachments/{$conversation->id}/".Str::random(40).'.'.pathinfo($file->path, PATHINFO_EXTENSION);
                    Storage::put($path, Storage::get($file->path));
                    $message->attachments()->create(['path' => $path] + $file->only(['name', 'mime', 'size', 'width', 'height', 'duration', 'waveform']));
                }
                $this->touch($conversation, $message);

                return $message;
            });
        } catch (Throwable $error) {
            Storage::delete($paths);

            throw $error;
        }

        $this->publish($conversation, $message);

        return $message;
    }

    /** La conversation remonte dans la liste, et l'auteur a forcément lu son propre message. */
    private function touch(Conversation $conversation, Message $message): void
    {
        $conversation->update(['last_message_at' => now()]);
        $conversation->members()->updateExistingPivot($message->user_id, [
            'last_read_message_id' => $message->id,
            'last_delivered_message_id' => $message->id,
        ]);
    }

    private function publish(Conversation $conversation, Message $message): void
    {
        $this->announce(new MessageCreated($conversation->memberIds(), $this->payload($message)));
        $this->push->messageSent($message);
    }

    /** Ligne d'information dans un groupe (arrivée, départ, nouveau nom…). */
    public function system(Conversation $conversation, User $actor, string $text): void
    {
        $message = $conversation->messages()->create([
            'user_id' => $actor->id,
            'type' => Message::SYSTEM,
            'body' => $text,
        ]);
        $conversation->update(['last_message_at' => now()]);

        // Envoyé aussi à l'auteur : la réponse HTTP de ces actions ne contient pas ce message.
        broadcast(new MessageCreated($conversation->memberIds(), $this->payload($message)));
    }

    public function edit(Message $message, ?string $body): Message
    {
        if ($message->body !== $body) {
            $keepsLink = LinkPreviewService::firstUrl($message->body) === LinkPreviewService::firstUrl($body);
            $message->update(['body' => $body, 'edited_at' => now()]);
            $this->syncMentions($message->conversation, $message);
            if (! $keepsLink) {
                $this->previews->forget($message);
            }
            $this->updated($message);
        }

        return $message;
    }

    public function delete(Message $message): Message
    {
        $paths = $message->attachments()->pluck('path')->all();
        $this->previews->forget($message);

        DB::transaction(function () use ($message) {
            $message->update(['body' => null, 'deleted_at' => now()]);
            $message->attachments()->delete();
            $message->reactions()->delete();
            $message->poll()->delete();
            $message->mentions()->detach();
            Conversation::where('pinned_message_id', $message->id)->update(['pinned_message_id' => null]);
            DB::table('stars')->where('message_id', $message->id)->delete();
        });

        Storage::delete($paths);
        $this->updated($message);

        return $message;
    }

    /** Ajoute la réaction, ou la retire si elle existe déjà. */
    public function toggleReaction(Message $message, User $user, string $emoji): Message
    {
        $attributes = ['user_id' => $user->id, 'emoji' => $emoji];

        if ($message->reactions()->where($attributes)->delete() === 0) {
            $message->reactions()->createOrFirst($attributes);
        }

        $this->updated($message);

        return $message;
    }

    public function deleteFiles(Conversation $conversation): void
    {
        Storage::deleteDirectory("attachments/{$conversation->id}");
        if ($conversation->avatar_path) {
            Storage::delete($conversation->avatar_path);
        }
    }

    private function expiry(Conversation $conversation): ?Carbon
    {
        return $conversation->message_ttl ? now()->addSeconds($conversation->message_ttl) : null;
    }

    /** Retrouve les membres cités dans le texte. Une mention n'a de sens que dans un groupe. */
    private function syncMentions(Conversation $conversation, Message $message): void
    {
        $names = $conversation->isGroup() && preg_match_all('/(?<![\w@.])@([a-z0-9_.]{3,31})/i', (string) $message->body, $matches)
            ? collect($matches[1])->map(fn (string $name) => mb_strtolower($name))
            : collect();
        // « @lucas. » : le point peut finir la phrase, ou faire partie du pseudo.
        $names = $names->merge($names->map(fn (string $name) => rtrim($name, '.')))->unique();
        $members = $names->isEmpty() ? collect() : $conversation->members()->whereIn('username', $names)->get();

        $message->mentions()->sync($members->mapWithKeys(fn (User $user) => [$user->id => ['username' => $user->username]]));
    }

    private function alreadySent(User $author, ?string $clientId): ?Message
    {
        return $clientId
            ? Message::withoutGlobalScope(Message::ALIVE)->where('user_id', $author->id)->where('client_id', $clientId)->first()
            : null;
    }

    public function updated(Message $message): void
    {
        $this->announce(new MessageUpdated($message->conversation->memberIds(), $this->payload($message)));
    }

    /** L'onglet qui agit reçoit déjà la réponse HTTP : il est exclu de la diffusion. */
    private function announce(MessageCreated|MessageUpdated $event): void
    {
        broadcast($event)->toOthers();
    }

    /** @return array<string, mixed> */
    private function payload(Message $message): array
    {
        return ['message' => (new MessageResource($message->load(Message::DISPLAY)))->resolve()];
    }
}
