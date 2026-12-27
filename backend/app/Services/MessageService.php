<?php

namespace App\Services;

use App\Events\MessageCreated;
use App\Events\MessageUpdated;
use App\Http\Resources\MessageResource;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Throwable;

class MessageService
{
    public function __construct(private PushService $push) {}

    /**
     * @param  array{body?: ?string, client_id?: ?string, reply_to_id?: ?int, voice?: ?array{duration: int, waveform?: array<int, int>}}  $data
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
                ]);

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
                $message = $conversation->messages()->create(['user_id' => $author->id, 'body' => $source->body, 'forwarded' => true]);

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
            $message->update(['body' => $body, 'edited_at' => now()]);
            $this->updated($message);
        }

        return $message;
    }

    public function delete(Message $message): Message
    {
        $paths = $message->attachments()->pluck('path')->all();

        DB::transaction(function () use ($message) {
            $message->update(['body' => null, 'deleted_at' => now()]);
            $message->attachments()->delete();
            $message->reactions()->delete();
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

    private function alreadySent(User $author, ?string $clientId): ?Message
    {
        return $clientId
            ? Message::where('user_id', $author->id)->where('client_id', $clientId)->first()
            : null;
    }

    private function updated(Message $message): void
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
