<?php

namespace App\Services;

use App\Events\ConversationRemoved;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\LinkPreview;
use App\Models\Message;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AccountService
{
    public function __construct(private ConversationService $conversations, private MessageService $messages) {}

    /** Efface le compte et tout ce qu'il a envoyé. Les groupes continuent sans lui. */
    public function delete(User $user): void
    {
        foreach ($user->conversations()->get() as $conversation) {
            if ($conversation->isGroup()) {
                $this->conversations->removeMember($conversation, $user, $user);

                continue;
            }

            $members = $conversation->memberIds();
            $this->messages->deleteFiles($conversation);
            $conversation->delete();
            broadcast(new ConversationRemoved($members, ['conversation_id' => $conversation->id]));
        }

        // Fichiers restés dans des groupes, y compris ceux quittés avant.
        $mine = Message::withoutGlobalScope(Message::ALIVE)->where('user_id', $user->id)->select('id');
        $paths = [
            ...Attachment::whereIn('message_id', $mine)->pluck('path'),
            ...LinkPreview::whereIn('message_id', $mine)->whereNotNull('image_path')->pluck('image_path'),
        ];
        $groups = Conversation::whereHas('messages', fn ($query) => $query->where('user_id', $user->id))->get();

        DB::transaction(function () use ($user) {
            DB::table('sessions')->where('user_id', $user->id)->delete();
            DB::table('password_codes')->where('email', $user->email)->delete();
            $user->delete();
        });

        Storage::delete(array_filter([...$paths, $user->avatar_path]));
        $groups->each(fn (Conversation $group) => $this->conversations->reloadMessages($group));
    }
}
