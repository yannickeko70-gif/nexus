<?php

namespace Tests\Feature;

use App\Mail\ResetCodeMail;
use App\Models\Message;
use App\Models\User;
use App\Services\ConversationService;
use App\Services\DemoService;
use App\Services\MessageService;
use App\Services\PushService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use ReflectionClassConstant;
use ReflectionMethod;
use Tests\TestCase;

/** Français et anglais, et tâche quotidienne. */
class LanguageTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        config(['sanctum.stateful' => ['nexus.test']]);
        $this->withHeader('Origin', 'https://nexus.test');
    }

    public function test_chaque_texte_a_sa_traduction(): void
    {
        $english = json_decode(File::get(lang_path('en.json')), true);
        $files = [...File::allFiles(app_path()), ...File::allFiles(base_path('bootstrap')), ...File::allFiles(resource_path('views'))];
        $used = [];
        foreach ($files as $file) {
            preg_match_all('/__\(\s*(?:\'((?:[^\'\\\\]|\\\\.)*)\'|"((?:[^"\\\\]|\\\\.)*)")/', $file->getContents(), $matches, PREG_SET_ORDER);
            foreach ($matches as $match) {
                $used[] = stripslashes(($match[1] ?? '') !== '' ? $match[1] : $match[2]);
            }
        }
        $used = array_filter($used, fn (string $text) => $text !== 'auth.failed');
        $this->assertGreaterThan(25, count($used));
        $this->assertSame([], array_values(array_diff($used, array_keys($english))));

        // Les variables (« :name ») sont les mêmes des deux côtés.
        foreach ($english as $french => $text) {
            preg_match_all('/:[a-z]+/', $french, $before);
            preg_match_all('/:[a-z]+/', $text, $after);
            $this->assertEqualsCanonicalizing($before[0], $after[0], $french);
        }
        $this->assertSame(array_keys(Arr::dot(require lang_path('fr/validation.php'))), array_keys(Arr::dot(require lang_path('en/validation.php'))));
    }

    public function test_les_erreurs_suivent_la_langue_demandee(): void
    {
        $wrong = ['email' => 'a@b.fr', 'password' => 'faux'];
        $this->postJson('/api/login', $wrong)->assertJsonPath('errors.email.0', 'Adresse e-mail ou mot de passe incorrect.');
        $this->withHeader('Accept-Language', 'en')->postJson('/api/login', $wrong)->assertJsonPath('errors.email.0', 'Wrong email address or password.');
        $this->withHeader('Accept-Language', 'de')->postJson('/api/login', $wrong)->assertJsonPath('errors.email.0', 'Adresse e-mail ou mot de passe incorrect.');
    }

    public function test_demo_en_anglais(): void
    {
        $this->withHeader('Accept-Language', 'en')->postJson('/api/demo')->assertSuccessful()->assertJsonPath('name', 'Visitor');
        $list = collect($this->getJson('/api/conversations')->assertOk()->json());
        $team = $list->firstWhere('type', 'group');
        $this->assertSame('Hackathon Project', $team['name']);
        $this->assertStringContainsString("we're only missing your vote!", $team['last_message']['body']);
        $this->assertStringStartsWith('@visiteur_', $team['last_message']['body']);
        $this->assertStringContainsString('room 204', $team['pinned_message']['body']);
        // Rien n'est resté en français dans la démo.
        $english = json_decode(File::get(lang_path('en.json')), true);
        $this->assertSame(0, Message::whereIn('body', array_keys(array_filter($english, fn ($text, $french) => $text !== $french, ARRAY_FILTER_USE_BOTH)))->count());
        foreach ((new ReflectionClassConstant(DemoService::class, 'REPLIES'))->getValue() as $reply) {
            $this->assertArrayHasKey($reply, $english);
        }
    }

    public function test_code_par_email_en_anglais(): void
    {
        Mail::fake();
        User::factory()->create(['email' => 'awa@nexus.test']);
        $this->withHeader('Accept-Language', 'en')->postJson('/api/password/code', ['email' => 'awa@nexus.test'])->assertNoContent();
        Mail::assertSent(ResetCodeMail::class, function (ResetCodeMail $mail) {
            $this->assertStringContainsString('is your Nexus code', $mail->envelope()->subject);
            $mail->assertSeeInHtml('Here is your code');
            $mail->assertDontSeeInHtml('Voici');

            return true;
        });
    }

    public function test_la_notification_suit_la_langue_de_l_appareil(): void
    {
        [$awa, $lucas] = User::factory(2)->create()->all();
        $lucas->update(['username' => 'lucas']);
        $group = app(ConversationService::class)->group($awa, 'Équipe', [$lucas->id]);
        $message = app(MessageService::class)->send($group, $awa, ['body' => 'Salut @lucas']);
        $content = new ReflectionMethod(PushService::class, 'content');
        $title = fn (string $locale) => $content->invoke(app(PushService::class), $message->load(Message::DISPLAY), true, $locale)['title'];

        $this->assertStringContainsString("{$awa->name} t'a mentionné", $title('fr'));
        $this->assertStringContainsString("{$awa->name} mentioned you", $title('en'));
    }

    public function test_tache_quotidienne(): void
    {
        [$awa, $lucas] = User::factory(2)->create()->all();
        $conversation = app(ConversationService::class)->direct($awa, $lucas);
        $old = $conversation->messages()->create(['user_id' => $awa->id, 'body' => 'Parti', 'expires_at' => now()->subHour()]);
        $kept = $conversation->messages()->create(['user_id' => $awa->id, 'body' => 'Reste']);
        $guest = User::factory()->create(['kind' => User::GUEST, 'created_at' => now()->subDays(2)]);
        DB::table('sessions')->insert([
            ['id' => 'vieille', 'user_id' => $awa->id, 'payload' => '', 'last_activity' => now()->subYear()->getTimestamp()],
            ['id' => 'recente', 'user_id' => $awa->id, 'payload' => '', 'last_activity' => now()->getTimestamp()],
        ]);

        $this->getJson('/api/daily')->assertOk()->assertExactJson(['ok' => true]);
        $this->assertDatabaseMissing('messages', ['id' => $old->id]);
        $this->assertDatabaseHas('messages', ['id' => $kept->id]);
        $this->assertModelMissing($guest);
        $this->assertSame(['recente'], DB::table('sessions')->pluck('id')->all());
    }
}
