<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

/** La démo : un compte temporaire par visiteur, avec des contacts fictifs et des discussions déjà remplies. */
class DemoService
{
    private const HOURS = 24;

    private const CONTACTS = [
        'awa' => ['Awa Diallo', 'Développeuse web, café et TypeScript'],
        'lucas' => ['Lucas Martin', 'Toujours partant pour un foot'],
        'ines' => ['Inès Benali', 'UX designer'],
        'thomas' => ['Thomas Petit', null],
        'mei' => ['Mei Chen', 'Data et randonnée'],
    ];

    private const REPLIES = [
        'Bien reçu 👍 Tu as vu les coches ? Une fois ton message lu, elles passent au bleu.',
        'Essaie aussi le micro : tu peux m\'envoyer un message vocal.',
        'Tu peux réagir à ce message, y répondre, ou épingler la conversation.',
        'Je suis un contact de démonstration, mes réponses sont écrites d\'avance. Crée un compte pour parler à de vraies personnes !',
    ];

    public function __construct(private MessageService $messages, private ConversationService $conversations) {}

    public function start(): User
    {
        $this->cleanUp();
        $contacts = $this->contacts();

        return DB::transaction(function () use ($contacts) {
            $code = Str::lower(Str::random(8));
            $guest = User::create([
                'name' => __('Visiteur'),
                'username' => "visiteur_$code",
                'email' => "$code@demo.invalid",
                'password' => Hash::make(Str::random(40)),
                'kind' => User::GUEST,
            ]);
            $people = $contacts->put('moi', $guest);

            $this->talk($people, null, ['moi', 'thomas'], 3000, 0, [
                ['moi', 'Thomas, tu as toujours mon chargeur ?'],
                ['thomas', 'Oui, je te le rends lundi, promis.'],
            ]);
            $team = $this->talk($people, __('Projet Hackathon'), ['moi', 'lucas', 'ines', 'mei'], 190, 0, [
                ['ines', 'J\'ai terminé les écrans de l\'inscription.'],
                ['mei', 'Super ! L\'API renvoie déjà les bonnes données, on peut tout brancher.'],
                ['lucas', 'Je m\'occupe du branchement cet après-midi.'],
                ['moi', 'Je relis la présentation. On répète à 18 h ?'],
                ['ines', '18 h, ça marche pour moi.'],
                ['mei', 'Pareil. Je réserve la salle 204.'],
            ]);
            $this->decorate($team, $people);
            $this->talk($people, null, ['moi', 'awa'], 12, 2, [
                ['awa', 'Salut ! Bienvenue sur Nexus.'],
                ['moi', 'Merci ! Ça marche en direct ?'],
                ['awa', 'Oui, écris-moi et je te réponds tout de suite.'],
                ['awa', 'Tu verras aussi quand ton message est reçu, puis lu.'],
            ]);

            return $guest;
        });
    }

    /** Fait avancer la réponse automatique : reçu, puis lu, puis réponse. */
    public function reply(Conversation $conversation, User $guest, string $step): ?Message
    {
        $bot = $conversation->members()->where('kind', User::BOT)->inRandomOrder()->firstOrFail();
        $last = $conversation->messages()->where('user_id', $guest->id)->max('id');
        abort_unless($last, 422);

        if ($step !== 'reply') {
            $column = $step === 'read' ? ['last_read_message_id' => $last, 'last_delivered_message_id' => $last] : ['last_delivered_message_id' => $last];
            DB::table('conversation_user')->where('conversation_id', $conversation->id)->where('user_id', '!=', $guest->id)->update($column);

            return null;
        }

        $count = $conversation->messages()->where('user_id', $guest->id)->where('created_at', '>=', $guest->created_at)->count();

        return $this->messages->send($conversation, $bot, ['body' => __(self::REPLIES[max(0, $count - 1) % count(self::REPLIES)])]);
    }

    /** @return Collection<string, User> */
    public function contacts(): Collection
    {
        return collect(self::CONTACTS)->map(function (array $person, string $username) {
            $user = User::firstOrCreate(['email' => "$username@nexus.test"], [
                'name' => $person[0],
                'username' => User::where('username', $username)->exists() ? "{$username}_demo" : $username,
                'bio' => $person[1],
                'password' => Hash::make(Str::random(40)),
                'kind' => User::BOT,
            ]);
            $user->forceFill(['last_seen_at' => now()])->saveQuietly();

            return $user;
        });
    }

    /** Efface les visiteurs de la veille, avec leurs discussions. */
    public function cleanUp(): void
    {
        $guests = User::where('kind', User::GUEST)->where('created_at', '<', now()->subHours(self::HOURS))->limit(20)->get();

        foreach ($guests as $guest) {
            foreach ($guest->conversations()->get() as $conversation) {
                $this->messages->deleteFiles($conversation);
                $conversation->delete();
            }
            if ($guest->avatar_path) {
                Storage::delete($guest->avatar_path);
            }
            DB::table('sessions')->where('user_id', $guest->id)->delete();
            $guest->delete();
        }
    }

    /**
     * @param  Collection<string, User>  $people
     * @param  array<int, string>  $names
     * @param  array<int, array{0: string, 1: string}>  $lines
     */
    private function talk(Collection $people, ?string $group, array $names, int $minutesAgo, int $unread, array $lines): Conversation
    {
        $ids = collect($names)->map(fn (string $name) => $people[$name]->id);
        $conversation = Conversation::create([
            'type' => $group ? Conversation::GROUP : Conversation::DIRECT,
            'name' => $group,
            'direct_key' => $group ? null : $ids->sort()->implode(':'),
            'created_by' => $ids->first(),
            'last_message_at' => now(),
        ]);

        $created = collect($lines)->map(function (array $line, int $index) use ($conversation, $people, $minutesAgo) {
            $message = $conversation->messages()->make(['user_id' => $people[$line[0]]->id, 'body' => __($line[1])]);
            $message->created_at = now()->subMinutes($minutesAgo - $index * 2);
            $message->save();

            return $message;
        });

        $conversation->update(['last_message_at' => $created->last()->created_at]);
        $readByGuest = $created[$created->count() - 1 - $unread]->id;
        foreach ($ids as $index => $id) {
            $conversation->members()->attach($id, [
                'role' => $group && $index === 0 ? 'admin' : 'member',
                'last_read_message_id' => $index === 0 ? $readByGuest : $created->last()->id,
                'last_delivered_message_id' => $created->last()->id,
            ]);
        }

        return $conversation;
    }

    /** Un sondage, une mention et un message épinglé, pour montrer ce qu'on peut faire dans un groupe. */
    private function decorate(Conversation $team, Collection $people): void
    {
        $add = function (string $name, string $body, int $minutesAgo) use ($team, $people): Message {
            $message = $team->messages()->make(['user_id' => $people[$name]->id, 'body' => __($body, ['username' => $people['moi']->username])]);
            $message->created_at = now()->subMinutes($minutesAgo);
            $message->save();

            return $message;
        };

        $poll = $add('lucas', 'On mange quoi après la présentation ?', 95);
        $options = $poll->poll()->create(['multiple' => false])->options()->createMany([['text' => __('Pizza')], ['text' => __('Thiéboudienne')], ['text' => __('Burger')]]);
        $options[0]->voters()->attach($people['lucas']->id);
        $options[1]->voters()->attach([$people['ines']->id, $people['mei']->id]);

        $guest = $people['moi'];
        $mention = $add('ines', '@:username il ne manque plus que ton vote !', 90);
        $mention->mentions()->attach($guest->id, ['username' => $guest->username]);

        $team->update([
            'pinned_message_id' => $team->messages()->where('body', __('Pareil. Je réserve la salle 204.'))->value('id'),
            'last_message_at' => $mention->created_at,
        ]);
        DB::table('conversation_user')->where('conversation_id', $team->id)->where('user_id', '!=', $guest->id)
            ->update(['last_read_message_id' => $mention->id, 'last_delivered_message_id' => $mention->id]);
        DB::table('conversation_user')->where('conversation_id', $team->id)->where('user_id', $guest->id)
            ->update(['last_read_message_id' => $poll->id, 'last_delivered_message_id' => $mention->id]);
    }
}
