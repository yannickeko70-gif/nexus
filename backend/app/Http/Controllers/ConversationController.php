<?php

namespace App\Http\Controllers;

use App\Events\ConversationRead;
use App\Http\Resources\ConversationResource;
use App\Http\Resources\MessageResource;
use App\Models\Attachment;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\ConversationService;
use App\Services\MessageService;
use App\Support\AvatarResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ConversationController extends Controller
{
    public function __construct(private ConversationService $conversations) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        // Pas de tâche planifiée chez l'hébergeur : le ménage se fait au passage, au plus toutes les 10 minutes.
        if (Cache::add('purge-expired', true, 600)) {
            rescue(fn () => app(MessageService::class)->purgeExpired());
        }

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
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:60'],
            'description' => ['sometimes', 'nullable', 'string', 'max:300'],
        ]);
        if (isset($data['name'])) {
            $this->conversations->rename($conversation, $request->user(), $data['name']);
        }
        if (array_key_exists('description', $data)) {
            $this->conversations->describe($conversation, $data['description']);
        }

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function updateAvatar(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('manage', $conversation);
        $request->validate(['avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048']]);
        $this->conversations->setAvatar($conversation, $request->user(), $request->file('avatar'));

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function avatar(Conversation $conversation): StreamedResponse
    {
        Gate::authorize('view', $conversation);

        return AvatarResponse::make($conversation->avatar_path);
    }

    /** Photos, fichiers ou messages vocaux d'une conversation, du plus récent au plus ancien. */
    public function media(Request $request, Conversation $conversation): JsonResponse
    {
        Gate::authorize('view', $conversation);
        $data = $request->validate([
            'type' => ['required', Rule::in(['images', 'files', 'voices'])],
            'before' => ['nullable', 'integer'],
        ]);

        $files = Attachment::query()
            ->whereHas('message', fn ($query) => $query->where('conversation_id', $conversation->id))
            ->when($data['type'] === 'images', fn ($query) => $query->whereIn('mime', Attachment::INLINE_IMAGES))
            ->when($data['type'] === 'voices', fn ($query) => $query->whereNotNull('duration'))
            ->when($data['type'] === 'files', fn ($query) => $query->whereNotIn('mime', Attachment::INLINE_IMAGES)->whereNull('duration'))
            ->when($data['before'] ?? null, fn ($query, $before) => $query->where('id', '<', $before))
            ->with('message.user')
            ->orderByDesc('id')
            ->limit(31)
            ->get();
        $page = $files->take(30);

        return response()->json([
            'data' => $page->map(fn (Attachment $file) => [
                ...MessageResource::attachment($file),
                'message_id' => $file->message_id,
                'user_name' => $file->message->user->name,
                'created_at' => $file->message->created_at->toISOString(),
            ])->values(),
            'next_before' => $files->count() > 30 ? $page->last()->id : null,
        ]);
    }

    /** Épingler, mettre en sourdine, changer les couleurs : réglages propres à chaque personne. */
    public function settings(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('view', $conversation);
        $data = $request->validate([
            'pinned' => ['sometimes', 'boolean'],
            'mute' => ['sometimes', Rule::in(['off', '8h', '1w', 'always'])],
            'theme' => ['sometimes', 'nullable', Rule::in(Conversation::THEMES)],
            'wallpaper' => ['sometimes', 'nullable', Rule::in(Conversation::WALLPAPERS)],
        ]);

        $changes = Arr::only($data, ['theme', 'wallpaper']);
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

    public function ttl(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('organize', $conversation);
        $data = $request->validate(['ttl' => ['present', 'nullable', 'integer', Rule::in(array_keys(Conversation::TTLS))]]);
        $this->conversations->setTtl($conversation, $request->user(), $data['ttl'] === null ? null : (int) $data['ttl']);

        return new ConversationResource($this->conversations->findFor($request->user(), $conversation));
    }

    public function pin(Request $request, Message $message): ConversationResource
    {
        Gate::authorize('pin', $message);
        $this->conversations->pin($message->conversation, $request->user(), $message);

        return new ConversationResource($this->conversations->findFor($request->user(), $message->conversation));
    }

    public function unpin(Request $request, Conversation $conversation): ConversationResource
    {
        Gate::authorize('organize', $conversation);
        $this->conversations->pin($conversation, $request->user(), null);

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
            // La personne masque ses lectures : seuls ses propres appareils sont prévenus.
            $recipients = $user->hide_read
                ? [$user->id]
                : $conversation->members()->where(fn ($query) => $query->where('hide_read', false)->orWhere('users.id', $user->id))->pluck('users.id')->all();
            if ($user->hide_read) {
                $this->conversations->announceDelivered($conversation, $user, (int) $data['message_id']);
            }
            broadcast(new ConversationRead($recipients, [
                'conversation_id' => $conversation->id,
                'user_id' => $user->id,
                'message_id' => (int) $data['message_id'],
            ]))->toOthers();
        }

        return response()->noContent();
    }
}
