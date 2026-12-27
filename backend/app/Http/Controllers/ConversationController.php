<?php

namespace App\Http\Controllers;

use App\Events\ConversationRead;
use App\Http\Resources\ConversationResource;
use App\Models\Conversation;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

class ConversationController extends Controller
{
    public function __construct(private ConversationService $conversations) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        return ConversationResource::collection($this->conversations->listFor($request->user())->get());
    }

    public function show(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('view', $conversation);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function store(Request $request): ConversationResource
    {
        $user = $request->user();
        $data = $request->validate([
            'type' => ['required', Rule::in([Conversation::DIRECT, Conversation::GROUP])],
            'user_id' => ['required_if:type,direct', 'integer', 'exists:users,id', Rule::notIn([$user->id])],
            'name' => ['required_if:type,group', 'nullable', 'string', 'max:60'],
            'user_ids' => ['required_if:type,group', 'array', 'min:1', 'max:'.(Conversation::MAX_MEMBERS - 1)],
            'user_ids.*' => ['integer', 'distinct', 'exists:users,id'],
        ]);

        $this->conversations->ensureCanTalk($user, $data['type'] === Conversation::DIRECT ? [$data['user_id']] : $data['user_ids']);

        $conversation = $data['type'] === Conversation::DIRECT
            ? $this->conversations->direct($user, User::findOrFail($data['user_id']))
            : $this->conversations->group($user, $data['name'], $data['user_ids']);

        return new ConversationResource($this->conversations->findFor($user, $conversation));
    }

    public function update(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        $data = $request->validate(['name' => ['required', 'string', 'max:60']]);
        $this->conversations->rename($conversation, $request->user(), $data['name']);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    /** Épingler, ou mettre en sourdine : réglages propres à chaque personne. */
    public function settings(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('view', $conversation);
        $data = $request->validate([
            'pinned' => ['sometimes', 'boolean'],
            'mute' => ['sometimes', Rule::in(['off', '8h', '1w', 'always'])],
        ]);

        $changes = [];
        if (isset($data['pinned'])) {
            $changes['pinned_at'] = $data['pinned'] ? now() : null;
        }
        if (isset($data['mute'])) {
            $changes['muted_until'] = match ($data['mute']) {
                'off' => null,
                '8h' => now()->addHours(8),
                '1w' => now()->addWeek(),
                'always' => now()->addYears(50),
            };
        }
        if ($changes) {
            $conversation->members()->updateExistingPivot($request->user()->id, $changes);
        }

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    /** Appelé quand Nexus est ouvert : tout ce qui m'attendait est maintenant « reçu ». */
    public function delivered(Request $request): Response
    {
        $user = $request->user();
        $data = $request->validate(['conversation_id' => ['nullable', 'integer']]);

        $pending = DB::table('conversation_user')
            ->join('messages', 'messages.conversation_id', '=', 'conversation_user.conversation_id')
            ->where('conversation_user.user_id', $user->id)
            ->when($data['conversation_id'] ?? null, fn ($query, $id) => $query->where('conversation_user.conversation_id', $id))
            ->whereRaw('messages.id > coalesce(conversation_user.last_delivered_message_id, 0)')
            ->groupBy('conversation_user.conversation_id')
            ->selectRaw('conversation_user.conversation_id as id, max(messages.id) as message_id')
            ->get();

        foreach ($pending as $row) {
            $this->conversations->markDelivered(Conversation::find($row->id), $user, $row->message_id);
        }

        return response()->noContent();
    }

    public function read(Request $request, Conversation $conversation): Response
    {
        Gate::authorize('view', $conversation);
        $user = $request->user();
        $data = $request->validate([
            'message_id' => ['required', 'integer', Rule::exists('messages', 'id')->where('conversation_id', $conversation->id)],
        ]);

        // On n'avance que vers l'avant : une requête en retard ne remet pas de messages en « non lu ».
        $changed = DB::table('conversation_user')
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $user->id)
            ->where(fn ($query) => $query
                ->whereNull('last_read_message_id')
                ->orWhere('last_read_message_id', '<', $data['message_id']))
            ->update(['last_read_message_id' => $data['message_id'], 'updated_at' => now()]);

        if ($changed) {
            $this->conversations->raiseDelivered($conversation, $user, $data['message_id']);
            broadcast(new ConversationRead($conversation->memberIds(), [
                'conversation_id' => $conversation->id,
                'user_id' => $user->id,
                'message_id' => (int) $data['message_id'],
            ]))->toOthers();
        }

        return response()->noContent();
    }
}
