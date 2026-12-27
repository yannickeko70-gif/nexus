<?php

namespace App\Http\Controllers;

use App\Http\Resources\MessageResource;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Poll;
use App\Services\PollService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class PollController extends Controller
{
    public function __construct(private PollService $polls) {}

    public function store(Request $request, Conversation $conversation): JsonResponse
    {
        Gate::authorize('write', $conversation);
        abort_unless($conversation->isGroup(), 422);
        $data = $request->validate([
            'question' => ['required', 'string', 'max:300'],
            'options' => ['required', 'array', 'min:2', 'max:'.Poll::MAX_OPTIONS],
            'options.*' => ['required', 'string', 'max:100', 'distinct:ignore_case'],
            'multiple' => ['boolean'],
            'client_id' => ['nullable', 'uuid'],
        ], ['options.*.distinct' => __('Deux réponses sont identiques.'), 'options.min' => __('Propose au moins deux réponses.')]);

        return $this->respond($this->polls->create($conversation, $request->user(), $data), 201);
    }

    /** Remplace mon vote. Une liste vide le retire. */
    public function vote(Request $request, Message $message): JsonResponse
    {
        Gate::authorize('vote', $message);
        $data = $request->validate(['option_ids' => ['present', 'array', 'max:'.Poll::MAX_OPTIONS], 'option_ids.*' => ['integer', 'distinct']]);

        return $this->respond($this->polls->vote($message, $request->user(), $data['option_ids']));
    }

    public function close(Message $message): JsonResponse
    {
        Gate::authorize('closePoll', $message);

        return $this->respond($this->polls->close($message));
    }

    private function respond(Message $message, int $status = 200): JsonResponse
    {
        return (new MessageResource($message->load(Message::DISPLAY)))->response()->setStatusCode($status);
    }
}
