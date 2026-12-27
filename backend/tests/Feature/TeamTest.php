<?php

namespace Tests\Feature;

use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\ConversationService;
use App\Services\LinkPreviewService;
use App\Services\MessageService;
use App\Services\PushService;
use App\Support\SafeHttp;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use ReflectionMethod;
use Tests\TestCase;

/** Invitations, sondages, mentions, message épinglé, messages éphémères, aperçus et couleurs. */
class TeamTest extends TestCase
{
    use RefreshDatabase;

    private User $awa;

    private User $lucas;

    private User $ines;

    private Conversation $group;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        config(['sanctum.stateful' => ['nexus.test']]);
        $this->withHeader('Origin', 'https://nexus.test');
        [$this->awa, $this->lucas, $this->ines] = collect(['awa', 'lucas', 'ines'])->map(fn ($name) => User::factory()->create(['username' => $name]))->all();
        $this->group = app(ConversationService::class)->group($this->awa, 'Équipe', [$this->lucas->id]);
    }

    private function send(User $author, array $data, ?Conversation $conversation = null): array
    {
        $id = ($conversation ?? $this->group)->id;

        return $this->actingAs($author)->postJson("/api/conversations/$id/messages", $data)->assertCreated()->json();
    }

    private function seenBy(User $user): array
    {
        return $this->actingAs($user)->getJson("/api/conversations/{$this->group->id}")->assertOk()->json();
    }

    public function test_lien_d_invitation(): void
    {
        $url = "/api/conversations/{$this->group->id}/invite";
        $this->actingAs($this->lucas)->postJson($url)->assertForbidden();
        $token = $this->actingAs($this->awa)->postJson($url)->assertOk()->json('invite_token');
        $this->assertSame(22, strlen($token));
        $this->assertNull($this->seenBy($this->lucas)['invite_token']);

        $this->send($this->awa, ['body' => 'Avant']);
        $this->actingAs($this->ines)->postJson("/api/invites/$token/join")->assertOk()->assertJsonPath('unread_count', 0);
        $this->postJson("/api/invites/$token/join")->assertOk();
        $this->assertSame(1, $this->group->messages()->where('body', 'like', '%a rejoint le groupe%')->count());

        // Retirer quelqu'un remplace le lien : il ne peut pas revenir avec l'ancien.
        $this->actingAs($this->awa)->deleteJson("/api/conversations/{$this->group->id}/members/{$this->ines->id}")->assertNoContent();
        $this->actingAs($this->ines)->postJson("/api/invites/$token/join")->assertNotFound();

        $guest = User::factory()->create(['kind' => User::GUEST]);
        $this->actingAs($guest)->postJson('/api/invites/'.$this->group->refresh()->invite_token.'/join')->assertForbidden();
        $this->actingAs($this->awa)->deleteJson($url)->assertOk()->assertJsonPath('invite_token', null);
    }

    public function test_page_d_invitation_sans_compte(): void
    {
        $this->group->update(['invite_token' => 'jeton']);
        $this->getJson('/api/invites/jeton')->assertOk()->assertExactJson(['name' => 'Équipe', 'description' => null, 'members_count' => 2]);
        $this->getJson('/api/invites/faux')->assertNotFound();
        $this->postJson('/api/invites/jeton/join')->assertUnauthorized();
    }

    public function test_sondage(): void
    {
        $url = "/api/conversations/{$this->group->id}/polls";
        $this->actingAs($this->lucas)->postJson($url, ['question' => 'Où ?', 'options' => ['Lyon', 'lyon']])->assertUnprocessable();
        $this->postJson($url, ['question' => 'Où ?', 'options' => ['Lyon']])->assertUnprocessable();
        $poll = $this->postJson($url, ['question' => 'Où ?', 'options' => ['Lyon', 'Lille', 'Nice']])->assertCreated()->json();
        [$lyon, $lille] = array_column($poll['poll']['options'], 'id');
        $vote = "/api/messages/{$poll['id']}/vote";

        $this->actingAs($this->awa)->putJson($vote, ['option_ids' => [$lyon]])->assertOk();
        $this->putJson($vote, ['option_ids' => [$lille]])->assertOk()
            ->assertJsonPath('poll.options.0.user_ids', [])->assertJsonPath('poll.options.1.user_ids', [$this->awa->id]);
        $this->putJson($vote, ['option_ids' => [$lyon, $lille]])->assertUnprocessable();
        $this->putJson($vote, ['option_ids' => [999]])->assertUnprocessable();
        $this->putJson($vote, ['option_ids' => []])->assertOk()->assertJsonPath('poll.options.1.user_ids', []);
        $this->actingAs($this->ines)->putJson($vote, ['option_ids' => [$lyon]])->assertForbidden();

        // Un sondage ne se modifie pas et ne se transfère pas ; seul son auteur le termine.
        $this->actingAs($this->awa)->postJson("/api/messages/{$poll['id']}/close")->assertForbidden();
        $this->actingAs($this->lucas)->patchJson("/api/messages/{$poll['id']}", ['body' => 'Quand ?'])->assertForbidden();
        $this->postJson("/api/messages/{$poll['id']}/forward", ['conversation_ids' => [$this->group->id]])->assertForbidden();
        $this->postJson("/api/messages/{$poll['id']}/close")->assertOk()->assertJsonPath('poll.closed', true);
        $this->putJson($vote, ['option_ids' => [$lyon]])->assertUnprocessable();

        $this->deleteJson("/api/messages/{$poll['id']}")->assertOk()->assertJsonPath('poll', null);
        $this->assertDatabaseEmpty('poll_options');

        $direct = app(ConversationService::class)->direct($this->awa, $this->lucas);
        $this->postJson("/api/conversations/{$direct->id}/polls", ['question' => 'Où ?', 'options' => ['A', 'B']])->assertUnprocessable();
    }

    public function test_sondage_a_choix_multiple(): void
    {
        $poll = $this->actingAs($this->awa)->postJson("/api/conversations/{$this->group->id}/polls", ['question' => 'Quand ?', 'options' => ['Lundi', 'Mardi'], 'multiple' => true])->json();
        $ids = array_column($poll['poll']['options'], 'id');
        $this->putJson("/api/messages/{$poll['id']}/vote", ['option_ids' => $ids])->assertOk()->assertJsonPath('poll.options.1.user_ids', [$this->awa->id]);
    }

    public function test_mentions(): void
    {
        $message = $this->send($this->awa, ['body' => 'Salut @Lucas. et @ines, écrivez à moi@lucas ou @inconnu']);
        $this->assertSame([['id' => $this->lucas->id, 'username' => 'lucas']], $message['mentions']);
        $this->assertTrue($this->seenBy($this->lucas)['mentioned']);
        $this->assertFalse($this->seenBy($this->awa)['mentioned']);

        $this->actingAs($this->lucas)->postJson("/api/conversations/{$this->group->id}/read", ['message_id' => $message['id']])->assertNoContent();
        $this->assertFalse($this->seenBy($this->lucas)['mentioned']);

        $this->actingAs($this->awa)->patchJson("/api/messages/{$message['id']}", ['body' => 'Rien'])->assertOk()->assertJsonPath('mentions', []);
    }

    public function test_une_mention_traverse_la_sourdine(): void
    {
        $this->actingAs($this->lucas)->patchJson("/api/conversations/{$this->group->id}/settings", ['mute' => 'always'])->assertOk();
        $this->lucas->pushSubscriptions()->create(['endpoint' => 'https://x', 'endpoint_hash' => 'x', 'public_key' => 'x', 'auth_token' => 'x']);
        $recipients = new ReflectionMethod(PushService::class, 'subscriptions');
        $count = fn (string $body) => $recipients->invoke(app(PushService::class), Message::with('mentions')->find($this->send($this->awa, ['body' => $body])['id']))->count();

        $this->assertSame(0, $count('Bonjour'));
        $this->assertSame(1, $count('Bonjour @lucas'));
    }

    public function test_message_epingle(): void
    {
        $message = $this->send($this->lucas, ['body' => 'Code wifi : 1234']);
        $this->postJson("/api/messages/{$message['id']}/pin")->assertForbidden();
        $this->actingAs($this->awa)->postJson("/api/messages/{$message['id']}/pin")->assertOk()->assertJsonPath('pinned_message.body', 'Code wifi : 1234');
        $this->assertSame($message['id'], $this->seenBy($this->lucas)['pinned_message']['id']);
        $this->actingAs($this->lucas)->deleteJson("/api/messages/{$message['id']}")->assertOk();
        $this->assertNull($this->seenBy($this->lucas)['pinned_message']);

        $direct = app(ConversationService::class)->direct($this->awa, $this->lucas);
        $private = $this->send($this->awa, ['body' => 'Ici'], $direct);
        $this->actingAs($this->lucas)->postJson("/api/messages/{$private['id']}/pin")->assertOk();
        $this->deleteJson("/api/conversations/{$direct->id}/pin")->assertOk()->assertJsonPath('pinned_message', null);
    }

    public function test_messages_ephemeres(): void
    {
        $url = "/api/conversations/{$this->group->id}";
        $kept = $this->send($this->awa, ['body' => 'Je reste']);
        $this->actingAs($this->lucas)->putJson("$url/ttl", ['ttl' => 86400])->assertForbidden();
        $this->actingAs($this->awa)->putJson("$url/ttl", ['ttl' => 60])->assertUnprocessable();
        $this->putJson("$url/ttl", ['ttl' => 86400])->assertOk()->assertJsonPath('message_ttl', 86400);

        $this->actingAs($this->awa)->post("$url/messages", ['body' => 'Je disparais @lucas', 'files' => [UploadedFile::fake()->create('note.txt', 1, 'text/plain')]], ['Accept' => 'application/json'])->assertCreated();
        $gone = Message::latest('id')->first();
        $this->assertNotNull($gone->expires_at);
        $answer = $this->send($this->lucas, ['body' => 'Vu', 'reply_to_id' => $gone->id]);
        $this->actingAs($this->awa)->postJson("/api/messages/{$gone->id}/pin")->assertOk();
        $file = $gone->attachments()->first();
        Storage::assertExists($file->path);
        // La réponse arrive un peu après : elle expire plus tard.
        DB::table('messages')->where('id', $answer['id'])->update(['expires_at' => now()->addDays(3)]);

        $this->travel(25)->hours();
        $bodies = collect($this->actingAs($this->lucas)->getJson("$url/messages")->json('data'))->pluck('body');
        $this->assertContains('Je reste', $bodies);
        $this->assertNotContains('Je disparais @lucas', $bodies);
        $this->getJson("/api/messages/{$gone->id}")->assertNotFound();
        $this->getJson("/api/attachments/{$file->id}")->assertNotFound();
        $this->assertSame([], $this->getJson('/api/search?q=disparais')->json());
        $this->assertNull($this->seenBy($this->lucas)['pinned_message']);
        $this->assertFalse($this->seenBy($this->lucas)['mentioned']);
        $this->assertStringContainsString('a épinglé un message', $this->seenBy($this->lucas)['last_message']['body']);
        $this->assertNull($this->getJson("/api/messages/{$answer['id']}")->assertOk()->json('reply_to'));

        app(MessageService::class)->purgeExpired();
        Storage::assertMissing($file->path);
        $this->assertDatabaseMissing('messages', ['id' => $gone->id]);
        $this->assertDatabaseHas('messages', ['id' => $kept['id']]);
    }

    public function test_couleurs_propres_a_chacun(): void
    {
        $url = "/api/conversations/{$this->group->id}/settings";
        $this->actingAs($this->awa)->patchJson($url, ['theme' => 'forest', 'wallpaper' => 'dots'])->assertOk()->assertJsonPath('theme', 'forest')->assertJsonPath('wallpaper', 'dots');
        $this->patchJson($url, ['theme' => 'fluo'])->assertUnprocessable();
        $this->patchJson($url, ['pinned' => true])->assertOk()->assertJsonPath('theme', 'forest');
        $this->assertNull($this->seenBy($this->lucas)['theme']);
        $this->actingAs($this->awa)->patchJson($url, ['theme' => null])->assertOk()->assertJsonPath('theme', null);
    }

    private function fakeWeb(array $pages): void
    {
        $this->app->instance(SafeHttp::class, new class($pages) extends SafeHttp
        {
            public function __construct(private array $pages) {}

            public function get(string $url, int $maxBytes): ?array
            {
                return isset($this->pages[$url]) ? ['url' => $url, 'complete' => true] + $this->pages[$url] : null;
            }
        });
    }

    public function test_apercu_d_un_lien(): void
    {
        $png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
        $this->fakeWeb([
            'https://site.fr/été' => ['type' => 'text/html; charset=utf-8', 'body' => '<title>Secours</title><meta property="og:title" content="L&#039;été à Dakar"><meta name="description" content="Un  bel   article"><meta property="og:image" content="/img/une.png">'],
            'https://site.fr/img/une.png' => ['type' => 'image/png', 'body' => $png],
            'https://site.fr/piege' => ['type' => 'text/html', 'body' => '<title>Piège</title><meta property="og:image" content="/faux.png">'],
            'https://site.fr/faux.png' => ['type' => 'image/png', 'body' => '<svg onload="alert(1)">'],
        ]);

        $message = $this->send($this->awa, ['body' => 'Regarde (https://site.fr/été), super']);
        $preview = $this->postJson("/api/messages/{$message['id']}/preview")->assertOk()->json('link_preview');
        $this->assertSame(["L'été à Dakar", 'Un bel article', 'site.fr'], [$preview['title'], $preview['description'], $preview['site']]);
        $this->actingAs($this->lucas)->get($preview['image_url'])->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->actingAs($this->ines)->getJson($preview['image_url'])->assertForbidden();
        $this->actingAs($this->lucas)->postJson("/api/messages/{$message['id']}/preview")->assertForbidden();

        $this->actingAs($this->awa)->patchJson("/api/messages/{$message['id']}", ['body' => 'https://site.fr/piege'])->assertJsonPath('link_preview', null);
        $this->assertSame([], Storage::allFiles('attachments'));
        $this->postJson("/api/messages/{$message['id']}/preview")->assertJsonPath('link_preview.title', 'Piège')->assertJsonPath('link_preview.image_url', null);

        $guest = User::factory()->create(['kind' => User::GUEST]);
        $this->group->members()->attach($guest);
        $sent = $this->send($guest, ['body' => 'https://site.fr/piege']);
        $this->postJson("/api/messages/{$sent['id']}/preview")->assertForbidden();
    }

    public function test_adresse_trouvee_dans_un_texte(): void
    {
        $this->assertSame('https://a.fr/b?c=1', LinkPreviewService::firstUrl('Voir https://a.fr/b?c=1.'));
        $this->assertSame('https://fr.wikipedia.org/wiki/Lyon_(ville)', LinkPreviewService::firstUrl('https://fr.wikipedia.org/wiki/Lyon_(ville)'));
        $this->assertNull(LinkPreviewService::firstUrl('javascript:alert(1)'));
    }
}
