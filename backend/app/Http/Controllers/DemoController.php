<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use App\Http\Resources\MessageResource;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\DemoService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class DemoController extends Controller
{
    public function __construct(private DemoService $demo) {}

    public function start(Request $request): AccountResource
    {
        $guest = $this->demo->start();
        Auth::guard('web')->login($guest);
        $request->session()->regenerate();

        return new AccountResource($guest);
    }

    public function reply(Request $request): JsonResponse
    {
        abort_unless($request->user()->kind === User::GUEST, 403);
        $data = $request->validate([
            'conversation_id' => ['required', 'integer', 'exists:conversations,id'],
            'step' => ['required', Rule::in(['delivered', 'read', 'reply'])],
        ]);
        $conversation = Conversation::findOrFail($data['conversation_id']);
        Gate::authorize('write', $conversation);
        $message = $this->demo->reply($conversation, $request->user(), $data['step']);

        return response()->json(['message' => $message ? new MessageResource($message->load(Message::DISPLAY)) : null]);
    }
}
