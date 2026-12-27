<?php

namespace App\Http\Controllers;

use App\Http\Resources\ConversationResource;
use App\Models\Conversation;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class MemberController extends Controller
{
    public function __construct(private ConversationService $conversations) {}

    public function store(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        $data = $request->validate([
            'user_ids' => ['required', 'array', 'min:1', 'max:'.Conversation::MAX_MEMBERS],
            'user_ids.*' => ['integer', 'distinct', 'exists:users,id'],
        ]);
        $this->conversations->ensureCanTalk($request->user(), $data['user_ids']);
        $this->conversations->addMembers($conversation, $request->user(), $data['user_ids']);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function update(Request $request, Conversation $conversation, User $user): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        abort_unless($conversation->hasMember($user), 404);
        $data = $request->validate(['role' => ['required', Rule::in(['admin', 'member'])]]);
        $this->conversations->setRole($conversation, $user, $data['role']);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function destroy(Request $request, Conversation $conversation, User $user): Response
    {
        // Chacun peut quitter un groupe ; seul un administrateur peut retirer quelqu'un d'autre.
        Gate::authorize($request->user()->is($user) ? 'leave' : 'manage', $conversation);
        abort_unless($conversation->hasMember($user), 404);
        $this->conversations->removeMember($conversation, $request->user(), $user);

        return response()->noContent();
    }
}
