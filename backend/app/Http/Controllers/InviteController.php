<?php

namespace App\Http\Controllers;

use App\Http\Resources\ConversationResource;
use App\Models\Conversation;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/** Lien d'invitation d'un groupe : quiconque l'a peut voir le nom du groupe et le rejoindre. */
class InviteController extends Controller
{
    public function __construct(private ConversationService $conversations) {}

    /** Visible sans compte : la page d'invitation doit dire où l'on est invité. */
    public function show(string $token): JsonResponse
    {
        $conversation = $this->find($token);

        return response()->json([
            'name' => $conversation->name,
            'description' => $conversation->description,
            'members_count' => $conversation->members()->count(),
        ]);
    }

    public function join(Request $request, string $token): ConversationResource
    {
        abort_unless($request->user()->kind === User::MEMBER, 403);
        $conversation = $this->find($token);
        $this->conversations->join($conversation, $request->user());

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    /** Crée le lien. S'il existe déjà, le remplace : l'ancien ne marche plus. */
    public function store(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        abort_unless($request->user()->kind === User::MEMBER, 403);
        $this->conversations->renewInvite($conversation);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function destroy(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        $this->conversations->removeInvite($conversation);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    private function find(string $token): Conversation
    {
        return Conversation::where('type', Conversation::GROUP)->where('invite_token', $token)->firstOrFail();
    }
}
