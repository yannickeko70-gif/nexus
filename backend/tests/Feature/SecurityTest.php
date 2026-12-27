<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Device;
use App\Support\Totp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Appareils connectés et double authentification. */
class SecurityTest extends TestCase
{
    use RefreshDatabase;

    private User $awa;

    protected function setUp(): void
    {
        parent::setUp();
        config(['sanctum.stateful' => ['nexus.test'], 'session.driver' => 'database']);
        $this->withHeader('Origin', 'https://nexus.test');
        $this->awa = User::factory()->create(['email' => 'awa@nexus.test', 'password' => 'motdepasse']);
    }

    /** Chaque appareil a ses propres cookies : on repart de zéro à chaque changement. */
    private function on(?string $session): static
    {
        $this->app['auth']->forgetGuards();
        $this->app['session']->forgetDrivers();
        $this->app->forgetInstance('session.store');
        $this->app->forgetInstance('auth.driver');
        $this->withCredentials();
        $this->defaultCookies = $session ? [config('session.cookie') => $session] : [];

        return $this;
    }

    private function login(array $extra = []): string
    {
        $response = $this->on(null)->postJson('/api/login', ['email' => 'awa@nexus.test', 'password' => 'motdepasse', ...$extra])->assertSuccessful();

        return $response->getCookie(config('session.cookie'))->getValue();
    }

    private function enable(string $session): array
    {
        $secret = $this->on($session)->postJson('/api/user/two-factor', ['password' => 'motdepasse'])->assertOk()->json('secret');
        $codes = $this->on($session)->postJson('/api/user/two-factor/confirm', ['code' => Totp::code($secret)])
            ->assertOk()->assertJsonPath('account.two_factor', true)->json('recovery_codes');

        return [$secret, $codes];
    }

    public function test_code_conforme_a_la_norme(): void
    {
        // Valeurs de la RFC 6238, annexe B (secret « 12345678901234567890 »).
        $secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
        $this->assertSame('287082', Totp::code($secret, intdiv(59, 30)));
        $this->assertSame('081804', Totp::code($secret, intdiv(1111111109, 30)));
        $this->assertSame('005924', Totp::code($secret, intdiv(1234567890, 30)));
    }

    public function test_appareils_et_deconnexion_a_distance(): void
    {
        $phone = $this->withHeader('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148')->login();
        $laptop = $this->withHeader('User-Agent', 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36')->login();

        $devices = $this->on($laptop)->getJson('/api/user/devices')->assertOk()->assertJsonCount(2)->json();
        $this->assertSame([true, 'Chrome', 'Windows'], [$devices[0]['current'], $devices[0]['browser'], $devices[0]['system']]);
        $this->assertSame(['Appli Nexus', 'iPhone', true], [$devices[1]['browser'], $devices[1]['system'], $devices[1]['mobile']]);
        $this->assertDatabaseMissing('sessions', ['id' => $devices[1]['id']]);

        $this->awa->pushSubscriptions()->create(['endpoint' => 'https://x', 'endpoint_hash' => 'x', 'public_key' => 'x', 'auth_token' => 'x', 'device' => $devices[1]['id']]);
        $this->on($phone)->getJson('/api/user')->assertOk();
        $this->on($laptop)->deleteJson("/api/user/devices/{$devices[0]['id']}")->assertUnprocessable();
        $this->on($laptop)->deleteJson("/api/user/devices/{$devices[1]['id']}")->assertNoContent();
        $this->on($phone)->getJson('/api/user')->assertUnauthorized();
        $this->on($laptop)->getJson('/api/user')->assertOk();
        $this->assertDatabaseEmpty('push_subscriptions');

        $other = $this->login();
        $this->on($laptop)->deleteJson('/api/user/devices')->assertNoContent();
        $this->on($other)->getJson('/api/user')->assertUnauthorized();
        $this->on($laptop)->getJson('/api/user/devices')->assertJsonCount(1);
    }

    public function test_un_appareil_d_un_autre_compte_est_introuvable(): void
    {
        $mine = $this->login();
        DB::table('sessions')->insert(['id' => 'autre', 'user_id' => User::factory()->create()->id, 'payload' => '', 'last_activity' => time()]);
        $this->on($mine)->deleteJson('/api/user/devices/'.Device::id('autre'))->assertNotFound();
        $this->assertDatabaseHas('sessions', ['id' => 'autre']);
    }

    public function test_connexion_en_deux_temps(): void
    {
        $session = $this->login();
        $this->on($session)->postJson('/api/user/two-factor', ['password' => 'faux'])->assertUnprocessable();
        [$secret, $codes] = $this->enable($session);
        $this->assertCount(8, $codes);
        $this->assertStringNotContainsString($secret, (string) DB::table('users')->value('two_factor_secret'));

        $pending = $this->on(null)->postJson('/api/login', ['email' => 'awa@nexus.test', 'password' => 'motdepasse'])->assertStatus(202)->assertExactJson(['two_factor' => true]);
        $pending = $pending->getCookie(config('session.cookie'))->getValue();
        $this->on($pending)->getJson('/api/user')->assertUnauthorized();
        $this->on($pending)->postJson('/api/login/code', ['code' => '000000'])->assertUnprocessable();
        // Le code qui a servi à l'activation ne sert pas deux fois.
        $this->on($pending)->postJson('/api/login/code', ['code' => Totp::code($secret)])->assertUnprocessable();

        $this->travel(31)->seconds();
        $entered = $this->on($pending)->postJson('/api/login/code', ['code' => Totp::code($secret)])->assertOk()->assertJsonPath('two_factor', true);
        $this->on($entered->getCookie(config('session.cookie'))->getValue())->getJson('/api/user')->assertOk();
    }

    public function test_code_de_secours_et_desactivation(): void
    {
        $session = $this->login();
        [, $codes] = $this->enable($session);
        $this->travel(2)->minutes();

        $this->on($this->login())->postJson('/api/login/code', ['code' => strtoupper($codes[0])])->assertOk();
        $this->on($this->login())->postJson('/api/login/code', ['code' => $codes[0]])->assertUnprocessable();

        $this->on($session)->deleteJson('/api/user/two-factor', ['password' => 'motdepasse'])->assertOk()->assertJsonPath('two_factor', false);
        $this->on($this->login())->getJson('/api/user')->assertOk();
    }

    public function test_nombre_d_essais_limite(): void
    {
        $this->enable($this->login());
        $this->travel(2)->minutes();
        $pending = $this->login();
        foreach (range(1, 5) as $try) {
            $this->on($pending)->postJson('/api/login/code', ['code' => '000000'])->assertUnprocessable();
        }
        $this->on($pending)->postJson('/api/login/code', ['code' => '000000'])->assertTooManyRequests();
        // Recommencer la connexion ne remet pas le compteur à zéro.
        $this->on($this->login())->postJson('/api/login/code', ['code' => '000000'])->assertTooManyRequests();
    }

    public function test_connexion_expiree_ou_absente(): void
    {
        $this->on(null)->postJson('/api/login/code', ['code' => '123456'])->assertUnprocessable()->assertJsonValidationErrors('expired');
        $this->enable($this->login());
        $pending = $this->login();
        $this->travel(11)->minutes();
        $this->on($pending)->postJson('/api/login/code', ['code' => '123456'])->assertJsonValidationErrors('expired');
    }
}
