<?php

namespace Database\Seeders;

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/** Comptes et conversations de démonstration. Mot de passe de chaque compte : « password ». */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // Jamais de comptes au mot de passe public en production.
        if (app()->isProduction() || User::where('email', 'awa@palabre.test')->exists()) {
            return;
        }

        $people = collect([
            'awa' => ['Awa Diallo', 'Développeuse web, café et TypeScript'],
            'lucas' => ['Lucas Martin', 'Toujours partant pour un foot'],
            'ines' => ['Inès Benali', 'UX designer'],
            'thomas' => ['Thomas Petit', null],
            'mei' => ['Mei Chen', 'Data et randonnée'],
        ])->map(fn (array $person, string $username) => User::create([
            'name' => $person[0],
            'username' => $username,
            'email' => "$username@palabre.test",
            'bio' => $person[1],
            'password' => Hash::make('password'),
            'last_seen_at' => now()->subHours(rand(1, 20)),
        ]));

        $this->talk($people, Conversation::DIRECT, null, ['awa', 'lucas'], 1500, [
            ['lucas', 'Salut Awa ! Tu as pu regarder la maquette du portfolio ?'],
            ['awa', 'Oui, hier soir. La page d\'accueil est très claire.'],
            ['awa', 'Je raccourcirais juste le texte de présentation, on veut voir les projets plus vite.'],
            ['lucas', 'Bonne idée, je coupe ça en deux ce midi.'],
            ['lucas', 'Et pour les captures d\'écran, plutôt clair ou sombre ?'],
            ['awa', 'Clair, ça ressortira mieux.'],
            ['lucas', 'Parfait, je t\'envoie la nouvelle version ce soir 🙌'],
        ]);

        $this->talk($people, Conversation::GROUP, 'Projet Hackathon', ['awa', 'lucas', 'ines', 'mei'], 200, [
            ['ines', 'J\'ai terminé les écrans de l\'inscription.'],
            ['mei', 'Super ! L\'API renvoie déjà les bonnes données, on peut tout brancher.'],
            ['lucas', 'Je m\'occupe du branchement cet après-midi.'],
            ['awa', 'Je relis la présentation. On répète à 18 h ?'],
            ['ines', '18 h, ça marche pour moi.'],
            ['mei', 'Pareil. Je réserve la salle 204.'],
        ]);

        $this->talk($people, Conversation::DIRECT, null, ['awa', 'thomas'], 4000, [
            ['awa', 'Thomas, tu as toujours mon chargeur ?'],
            ['thomas', 'Oui, je te le rends lundi, promis.'],
        ]);
    }

    private function talk($people, string $type, ?string $name, array $usernames, int $minutesAgo, array $lines): void
    {
        $ids = collect($usernames)->map(fn ($username) => $people[$username]->id);
        $conversation = Conversation::create([
            'type' => $type,
            'name' => $name,
            'direct_key' => $type === Conversation::DIRECT ? $ids->sort()->implode(':') : null,
            'created_by' => $ids->first(),
            'last_message_at' => now(),
        ]);
        $ids->each(fn ($id, $index) => $conversation->members()->attach($id, [
            'role' => $type === Conversation::GROUP && $index === 0 ? 'admin' : 'member',
        ]));

        foreach ($lines as $index => [$author, $body]) {
            $date = now()->subMinutes($minutesAgo - $index * 4);
            $message = $conversation->messages()->make(['user_id' => $people[$author]->id, 'body' => $body]);
            $message->created_at = $date;
            $message->save();
            $conversation->update(['last_message_at' => $date]);
        }

        $conversation->members()->each(
            fn (User $user) => $conversation->members()->updateExistingPivot($user->id, ['last_read_message_id' => $message->id])
        );
    }
}
