<?php

namespace App\Services;

use App\Events\ConversationChanged;
use App\Events\ConversationDelivered;
use App\Events\ConversationRemoved;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ConversationService
{
    /** Les lignes d'information (« Awa a créé le groupe ») restent en français dans la base : l'interface les traduit. */
    public function __construct(private MessageService $messages) {}

    /** Conversations visibles par une personne, avec son nombre de messages non lus. */
    public function listFor(User $user): BelongsToMany
    {
        $unread = Message::query()
            ->selectRaw('count(*)')
            ->whereColumn('messages.conversation_id', 'conversations.id')
            ->whereRaw('messages.id > coalesce(conversation_user.last_read_message_id, 0)')
            ->where('messages.user_id', '!=', $user->id)
            ->where('messages.type', Message::TEXT)
            ->whereNull('messages.deleted_at');

        $mentions = DB::table('mentions')
            ->join('messages', 'messages.id', '=', 'mentions.message_id')
            ->selectRaw('count(*)')
            ->whereColumn('messages.conversation_id', 'conversations.id')
            ->whereRaw('messages.id > coalesce(conversation_user.last_read_message_id, 0)')
            ->where('mentions.user_id', $user->id)
            ->where('messages.user_id', '!=', $user->id)
            ->where(fn ($query) => $query->whereNull('messages.expires_at')->orWhere('messages.expires_at', '>', now()));

        return $user->conversations()
            ->select('conversations.*')
            ->selectSub($unread, 'unread_count')
            ->selectSub($mentions, 'unread_mentions')
            // Une conversation privée encore vide n'apparaît que chez la personne qui l'a ouverte.
            ->where(fn ($query) => $query
                ->where('conversations.type', Conversation::GROUP)
                ->orWhere('conversations.created_by', $user->id)
                ->orWhereHas('messages'))
            ->with([
                'members',
                ...array_map(fn ($relation) => "lastMessage.$relation", Message::DISPLAY),
                ...array_map(fn ($relation) => "pinnedMessage.$relation", Message::DISPLAY),
            ])
            ->orderByRaw('case when conversation_user.pinned_at is null then 1 else 0 end')
            ->orderByDesc('conversations.last_message_at')
            ->orderByDesc('conversations.id');
    }

    public function findFor(User $user, Conversation $conversation): Conversation
    {
        return $this->listFor($user)->whereKey($conversation->id)->firstOrFail();
    }

    public function direct(User $author, User $other): Conversation
    {
        $ids = [$author->id, $other->id];
        sort($ids);

        return DB::transaction(function () use ($author, $ids) {
            $conversation = Conversation::firstOrCreate(
                ['direct_key' => implode(':', $ids)],
                ['type' => Conversation::DIRECT, 'created_by' => $author->id, 'last_message_at' => now()],
            );

            if ($conversation->wasRecentlyCreated) {
                $conversation->members()->attach($ids);
            } elseif ($conversation->created_by !== $author->id && ! $conversation->messages()->exists()) {
                // L'autre personne l'avait ouverte sans écrire : elle devient visible pour nous aussi.
                $conversation->update(['created_by' => $author->id]);
            }

            return $conversation;
        });
    }

    /** @param  array<int, int>  $userIds */
    public function group(User $author, string $name, array $userIds): Conversation
    {
        $userIds = array_values(array_diff(array_unique($userIds), [$author->id]));

        $conversation = DB::transaction(function () use ($author, $name, $userIds) {
            $conversation = Conversation::create([
                'type' => Conversation::GROUP,
                'name' => $name,
                'created_by' => $author->id,
                'last_message_at' => now(),
            ]);
            $conversation->members()->attach($author->id, ['role' => 'admin']);
            $conversation->members()->attach($userIds);

            return $conversation;
        });

        $this->messages->system($conversation, $author, "{$author->name} a créé le groupe");

        return $conversation;
    }

    public function rename(Conversation $conversation, User $actor, string $name): void
    {
        if ($conversation->name === $name) {
            return;
        }

        $conversation->update(['name' => $name]);
        $this->messages->system($conversation, $actor, "{$actor->name} a renommé le groupe « $name »");
        $this->changed($conversation);
    }

    public function describe(Conversation $conversation, ?string $description): void
    {
        if ($conversation->description !== $description) {
            $conversation->update(['description' => $description]);
            $this->changed($conversation);
        }
    }

    public function setAvatar(Conversation $conversation, User $actor, UploadedFile $file): void
    {
        $previous = $conversation->avatar_path;
        $conversation->update(['avatar_path' => $file->store('avatars')]);
        if ($previous) {
            Storage::delete($previous);
        }
        $this->messages->system($conversation, $actor, "{$actor->name} a changé la photo du groupe");
        $this->changed($conversation);
    }

    /** @param  array<int, int>  $userIds */
    public function addMembers(Conversation $conversation, User $actor, array $userIds): void
    {
        $added = DB::transaction(function () use ($conversation, $userIds) {
            // Verrou : deux ajouts simultanés ne peuvent pas dépasser la limite.
            Conversation::whereKey($conversation->id)->lockForUpdate()->first();
            $current = $conversation->memberIds();
            $new = array_values(array_diff(array_unique($userIds), $current));

            if (count($current) + count($new) > Conversation::MAX_MEMBERS) {
                throw ValidationException::withMessages([
                    'user_ids' => __('Un groupe est limité à :max membres.', ['max' => Conversation::MAX_MEMBERS]),
                ]);
            }

            $conversation->members()->attach($new);

            return User::whereKey($new)->orderBy('name')->pluck('name');
        });

        if ($added->isNotEmpty()) {
            $this->messages->system($conversation, $actor, "{$actor->name} a ajouté ".$added->join(', ', ' et '));
            $this->changed($conversation);
        }
    }

    /** Arrivée par le lien d'invitation. */
    public function join(Conversation $conversation, User $user): void
    {
        $joined = DB::transaction(function () use ($conversation, $user) {
            Conversation::whereKey($conversation->id)->lockForUpdate()->first();
            if ($conversation->hasMember($user)) {
                return false;
            }
            if ($conversation->members()->count() >= Conversation::MAX_MEMBERS) {
                throw ValidationException::withMessages(['invite' => __('Ce groupe est complet.')]);
            }
            // Le passé du groupe reste lisible, mais ne compte pas comme « non lu ».
            $last = $conversation->messages()->max('id');
            $conversation->members()->attach($user->id, ['last_read_message_id' => $last, 'last_delivered_message_id' => $last]);

            return true;
        });

        if ($joined) {
            $this->messages->system($conversation, $user, "{$user->name} a rejoint le groupe avec le lien d'invitation");
            $this->changed($conversation);
        }
    }

    public function renewInvite(Conversation $conversation): void
    {
        $conversation->update(['invite_token' => Str::random(22)]);
        $this->changed($conversation);
    }

    public function removeInvite(Conversation $conversation): void
    {
        $conversation->update(['invite_token' => null]);
        $this->changed($conversation);
    }

    public function pin(Conversation $conversation, User $actor, ?Message $message): void
    {
        if ($conversation->pinned_message_id === $message?->id) {
            return;
        }
        $conversation->update(['pinned_message_id' => $message?->id]);
        if ($message) {
            $this->messages->system($conversation, $actor, "{$actor->name} a épinglé un message");
        }
        $this->changed($conversation);
    }

    public function setTtl(Conversation $conversation, User $actor, ?int $ttl): void
    {
        if ($conversation->message_ttl === $ttl) {
            return;
        }
        $conversation->update(['message_ttl' => $ttl]);
        $this->messages->system($conversation, $actor, $ttl
            ? "{$actor->name} a activé les messages éphémères : ils disparaissent après ".Conversation::TTLS[$ttl]
            : "{$actor->name} a désactivé les messages éphémères");
        $this->changed($conversation);
    }

    public function setRole(Conversation $conversation, User $member, string $role): void
    {
        DB::transaction(function () use ($conversation, $member, $role) {
            Conversation::whereKey($conversation->id)->lockForUpdate()->first();
            $otherAdmins = $conversation->members()
                ->wherePivot('role', 'admin')->where('users.id', '!=', $member->id)->exists();

            if ($role !== 'admin' && ! $otherAdmins) {
                throw ValidationException::withMessages(['role' => __('Le groupe doit garder au moins un administrateur.')]);
            }

            $conversation->members()->updateExistingPivot($member->id, ['role' => $role]);
        });

        $this->changed($conversation);
    }

    /** Retire une personne du groupe, ou la fait partir si elle agit pour elle-même. */
    public function removeMember(Conversation $conversation, User $actor, User $member): void
    {
        $isEmpty = DB::transaction(function () use ($conversation, $member) {
            Conversation::whereKey($conversation->id)->lockForUpdate()->first();
            $conversation->members()->detach($member->id);
            $remaining = $conversation->members()->get();

            // Le groupe garde toujours un administrateur : le plus ancien membre prend le relais.
            if ($remaining->isNotEmpty() && $remaining->every(fn (User $user) => $user->pivot->role !== 'admin')) {
                $conversation->members()->updateExistingPivot($remaining->first()->id, ['role' => 'admin']);
            }

            return $remaining->isEmpty();
        });

        // Le lien d'invitation permettrait à la personne retirée de revenir aussitôt.
        if (! $actor->is($member) && $conversation->invite_token) {
            $conversation->update(['invite_token' => Str::random(22)]);
        }

        broadcast(new ConversationRemoved([$member->id], ['conversation_id' => $conversation->id]));

        if ($isEmpty) {
            $this->messages->deleteFiles($conversation);
            $conversation->delete();

            return;
        }

        $this->messages->system($conversation, $actor, $actor->is($member)
            ? "{$actor->name} a quitté le groupe"
            : "{$actor->name} a retiré {$member->name}");
        $this->changed($conversation);
    }

    /** @param  array<int, int>  $userIds */
    public function ensureCanTalk(User $author, array $userIds): void
    {
        $others = User::whereKey($userIds)->whereKeyNot($author->id)->get();

        if ($others->contains(fn (User $other) => ! $author->canTalkTo($other))) {
            throw ValidationException::withMessages(['user_ids' => __("Tu ne peux pas écrire à l'une de ces personnes.")]);
        }
    }

    public function markDelivered(Conversation $conversation, User $user, int $messageId): void
    {
        if ($this->raiseDelivered($conversation, $user, $messageId)) {
            $this->announceDelivered($conversation, $user, $messageId);
        }
    }

    public function announceDelivered(Conversation $conversation, User $user, int $messageId): void
    {
        broadcast(new ConversationDelivered($conversation->memberIds(), [
            'conversation_id' => $conversation->id,
            'user_id' => $user->id,
            'message_id' => $messageId,
        ]))->toOthers();
    }

    /** N'avance que vers l'avant : une requête en retard ne fait pas reculer le statut. */
    public function raiseDelivered(Conversation $conversation, User $user, int $messageId): bool
    {
        return DB::table('conversation_user')
            ->where('conversation_id', $conversation->id)
            ->where('user_id', $user->id)
            ->whereRaw('coalesce(last_delivered_message_id, 0) < ?', [$messageId])
            ->update(['last_delivered_message_id' => $messageId]) > 0;
    }

    /** Un blocage change ce que les deux personnes peuvent faire dans leur conversation. */
    public function refreshDirect(User $first, User $second): void
    {
        $ids = [$first->id, $second->id];
        sort($ids);
        $conversation = Conversation::firstWhere('direct_key', implode(':', $ids));

        if ($conversation) {
            $this->changed($conversation);
        }
    }

    /** Un réglage de confidentialité change ce que les autres voient dans chaque conversation. */
    public function refreshAll(User $user): void
    {
        $user->conversations()->orderByDesc('last_message_at')->limit(50)->get()->each(fn (Conversation $conversation) => $this->changed($conversation));
    }

    /** Des messages ont disparu d'un coup : les membres rechargent toute la discussion. */
    public function reloadMessages(Conversation $conversation): void
    {
        broadcast(new ConversationChanged($conversation->memberIds(), ['conversation_id' => $conversation->id, 'reload' => true]));
    }

    private function changed(Conversation $conversation): void
    {
        broadcast(new ConversationChanged($conversation->memberIds(), ['conversation_id' => $conversation->id]));
    }
}
