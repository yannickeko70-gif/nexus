<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        // Sanctum n'ouvre une session que pour les requêtes venant de l'interface.
        config(['sanctum.stateful' => ['localhost:5173']]);
        $this->withHeader('Origin', 'http://localhost:5173');
    }

    private array $account = [
        'name' => 'Awa Diallo', 'username' => 'Awa_D', 'email' => 'Awa@Example.com', 'password' => 'motdepasse',
    ];

    public function test_inscription_puis_connexion(): void
    {
        $this->postJson('/api/register', $this->account)->assertCreated()
            ->assertJsonPath('username', 'awa_d')->assertJsonMissingPath('password');
        $this->getJson('/api/user')->assertSuccessful()->assertJsonPath('email', 'awa@example.com');

        $this->postJson('/api/logout')->assertNoContent();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/user')->assertUnauthorized();

        $this->postJson('/api/login', ['email' => 'awa@example.com', 'password' => 'mauvais-mdp'])->assertJsonValidationErrorFor('email');
        $this->postJson('/api/login', ['email' => 'AWA@example.com', 'password' => 'motdepasse'])->assertSuccessful();
    }

    public function test_pseudo_et_adresse_sont_uniques(): void
    {
        User::factory()->create(['username' => 'awa_d', 'email' => 'awa@example.com']);
        $this->postJson('/api/register', $this->account)->assertJsonValidationErrors([
            'username' => 'Ce pseudo est déjà pris.', 'email' => 'Un compte existe déjà avec cette adresse.',
        ]);
    }

    public function test_les_tentatives_de_connexion_sont_limitees(): void
    {
        foreach (range(1, 5) as $ignored) {
            $this->postJson('/api/login', ['email' => 'a@b.fr', 'password' => 'x'])->assertUnprocessable();
        }
        $this->postJson('/api/login', ['email' => 'a@b.fr', 'password' => 'x'])->assertTooManyRequests();
    }

    public function test_modifier_son_profil(): void
    {
        Storage::fake();
        $user = User::factory()->create(['password' => 'ancien-mdp']);
        $this->actingAs($user);

        $this->patchJson('/api/user', ['name' => 'Nouveau', 'username' => $user->username, 'bio' => 'Bonjour'])->assertOk()->assertJsonPath('bio', 'Bonjour');
        $url = $this->postJson('/api/user/avatar', ['avatar' => UploadedFile::fake()->image('moi.jpg')])->assertOk()->json('avatar_url');
        $this->get($url)->assertOk();

        $this->putJson('/api/user/password', ['current_password' => 'faux', 'password' => 'nouveau-mdp'])->assertJsonValidationErrorFor('current_password');
        $this->putJson('/api/user/password', ['current_password' => 'ancien-mdp', 'password' => 'nouveau-mdp'])->assertNoContent();
    }

    public function test_la_recherche_ne_montre_ni_soi_meme_ni_les_adresses(): void
    {
        $me = User::factory()->create(['name' => 'Marie Un']);
        User::factory()->create(['name' => 'Marie Deux']);

        $this->actingAs($me)->getJson('/api/users?search=marie')->assertJsonCount(1)
            ->assertJsonPath('0.name', 'Marie Deux')->assertJsonMissingPath('0.email');
        $this->getJson('/api/users?search=%25%25')->assertJsonCount(0);
        $this->getJson('/api/users?search=m')->assertUnprocessable();
    }

    public function test_tout_exige_une_connexion(): void
    {
        foreach (['/api/user', '/api/users?search=ab', '/api/conversations'] as $url) {
            $this->getJson($url)->assertUnauthorized();
        }
    }
}
