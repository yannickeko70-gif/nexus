<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\Poll;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PollService
{
    public function __construct(private MessageService $messages) {}

    /** @param  array{question: string, options: array<int, string>, multiple?: bool, client_id?: ?string}  $data */
    public function create(Conversation $conversation, User $author, array $data): Message
    {
        return $this->messages->send($conversation, $author, [
            'body' => $data['question'],
            'client_id' => $data['client_id'] ?? null,
            'poll' => ['options' => $data['options'], 'multiple' => $data['multiple'] ?? false],
        ]);
    }

    /** @param  array<int, int>  $optionIds */
    public function vote(Message $message, User $user, array $optionIds): Message
    {
        DB::transaction(function () use ($message, $user, $optionIds) {
            // Verrou : deux votes au même instant ne donnent pas deux réponses à un choix unique.
            $poll = Poll::where('message_id', $message->id)->lockForUpdate()->firstOrFail();
            $allowed = $poll->options()->pluck('id')->all();

            if ($poll->closed_at || array_diff($optionIds, $allowed) || (! $poll->multiple && count($optionIds) > 1)) {
                throw ValidationException::withMessages(['option_ids' => $poll->closed_at ? __('Ce sondage est terminé.') : __('Ce vote est invalide.')]);
            }

            DB::table('poll_votes')->where('user_id', $user->id)->whereIn('poll_option_id', $allowed)->delete();
            DB::table('poll_votes')->insert(array_map(fn (int $id) => ['poll_option_id' => $id, 'user_id' => $user->id], array_map(intval(...), $optionIds)));
        });
        $this->messages->updated($message);

        return $message;
    }

    public function close(Message $message): Message
    {
        $message->poll()->whereNull('closed_at')->update(['closed_at' => now()]);
        $this->messages->updated($message);

        return $message;
    }
}
