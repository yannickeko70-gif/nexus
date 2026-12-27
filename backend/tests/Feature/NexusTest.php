<?php

namespace Tests\Feature;

use App\Events\ConversationDelivered;
use App\Mail\ResetCodeMail;
use App\Models\Conversation;
use App\Models\PushSubscription;
use App\Models\User;
use App\Services\ConversationService;
use App\Services\WebPush;
use Aws\Command as AwsCommand;
use Aws\Exception\AwsException;
use Aws\MockHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as OutgoingRequest;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class NexusTest extends TestCase
{
    use RefreshDatabase;

    private const PUBLIC_KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';

    private const PRIVATE_KEY = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw';

    private const DEVICE_KEY = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';

    private User $awa;

    private User $lucas;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        Http::preventStrayRequests();
        config(['sanctum.stateful' => ['nexus.test']]);
        $this->withHeader('Origin', 'https://nexus.test');
        [$this->awa, $this->lucas] = User::factory(2)->create()->all();
    }

    private function direct(): Conversation
    {
        return app(ConversationService::class)->direct($this->awa, $this->lucas);
    }

    private function send(Conversation $conversation, User $author, array $data = ['body' => 'Bonjour'])
    {
        return $this->actingAs($author)->postJson("/api/conversations/{$conversation->id}/messages", $data);
    }

    public function test_un_message_est_recu_quand_le_destinataire_ouvre_nexus(): void
    {
        $conversation = $this->direct();
        $id = $this->send($conversation, $this->awa)->json('id');
        $status = fn () => $conversation->members()->find($this->lucas->id)->pivot->last_delivered_message_id;
        $this->assertNull($status());

        Event::fake([ConversationDelivered::class]);
        $this->actingAs($this->lucas)->postJson('/api/delivered')->assertNoContent();
        $this->postJson('/api/delivered', ['conversation_id' => $conversation->id])->assertNoContent();

        $this->assertSame($id, $status());
        Event::assertDispatchedTimes(ConversationDelivered::class, 1);
        $this->assertNull($conversation->members()->find($this->lucas->id)->pivot->last_read_message_id);
    }

    public function test_epingler_et_mettre_en_sourdine(): void
    {
        $old = $this->direct();
        $this->send($old, $this->awa);
        $recent = app(ConversationService::class)->group($this->awa, 'Équipe', [$this->lucas->id]);
        $this->actingAs($this->awa)->getJson('/api/conversations')->assertJsonPath('0.id', $recent->id);

        $this->patchJson("/api/conversations/{$old->id}/settings", ['pinned' => true, 'mute' => '8h'])->assertOk()
            ->assertJsonPath('pinned', true)->assertJsonPath('muted', true);
        $this->getJson('/api/conversations')->assertJsonPath('0.id', $old->id);
        $this->actingAs($this->lucas)->getJson("/api/conversations/{$old->id}")->assertJsonPath('pinned', false);

        $this->travel(9)->hours();
        $this->actingAs($this->awa)->getJson("/api/conversations/{$old->id}")->assertJsonPath('muted', false);
    }

    public function test_bloquer_empeche_les_deux_personnes_d_ecrire(): void
    {
        $conversation = $this->direct();
        $message = $this->send($conversation, $this->awa)->json('id');
        $this->actingAs($this->lucas)->postJson("/api/users/{$this->awa->id}/block")->assertNoContent();
        $this->getJson("/api/conversations/{$conversation->id}")->assertJsonPath('write_block', 'blocked_by_me');
        $this->getJson('/api/blocks')->assertJsonCount(1);
        $this->send($conversation, $this->lucas)->assertForbidden();

        $this->awa->unsetRelations();
        $this->send($conversation, $this->awa)->assertForbidden();
        $this->getJson("/api/conversations/{$conversation->id}")->assertJsonPath('write_block', 'unavailable');
        $this->postJson("/api/messages/$message/reactions", ['emoji' => '👍'])->assertForbidden();
        $this->getJson("/api/users?search={$this->lucas->username}")->assertJsonCount(0);
        $this->postJson('/api/conversations', ['type' => 'group', 'name' => 'Piège', 'user_ids' => [$this->lucas->id]])->assertUnprocessable();

        $this->lucas->unsetRelations();
        $this->actingAs($this->lucas)->deleteJson("/api/users/{$this->awa->id}/block")->assertNoContent();
        $this->awa->unsetRelations();
        $this->send($conversation, $this->awa)->assertCreated();
    }

    public function test_chercher_seulement_dans_ses_conversations(): void
    {
        $this->send($this->direct(), $this->awa, ['body' => 'Rendez-vous à la GARE demain']);
        $this->actingAs($this->lucas)->getJson('/api/search?q=gare')->assertJsonCount(1)->assertJsonPath('0.body', 'Rendez-vous à la GARE demain');
        $this->getJson('/api/search?q=%25%25')->assertJsonCount(0);
        $this->actingAs(User::factory()->create())->getJson('/api/search?q=gare')->assertJsonCount(0);
    }

    public function test_un_message_vocal_garde_sa_duree(): void
    {
        $conversation = $this->direct();
        $voice = ['duration' => 7, 'waveform' => [0, 50, 100]];
        $this->send($conversation, $this->awa, ['files' => [UploadedFile::fake()->create('vocal.m4a', 20, 'audio/mp4')], 'voice' => $voice])
            ->assertCreated()->assertJsonPath('attachments.0.voice', $voice);
        $this->send($conversation, $this->awa, ['files' => [UploadedFile::fake()->create('a.pdf', 20, 'application/pdf')], 'voice' => $voice])
            ->assertJsonValidationErrorFor('voice');
    }

    public function test_mot_de_passe_oublie_par_code(): void
    {
        Mail::fake();
        $this->postJson('/api/password/code', ['email' => 'inconnu@example.com'])->assertNoContent();
        Mail::assertNothingSent();

        $email = $this->awa->email;
        $this->postJson('/api/password/code', ['email' => mb_strtoupper($email)])->assertNoContent();
        $code = null;
        Mail::assertSent(ResetCodeMail::class, function (ResetCodeMail $mail) use (&$code, $email) {
            $code = $mail->code;

            return $mail->hasTo($email) && str_contains($mail->render(), $code) && ! str_contains($mail->render(), 'http');
        });

        $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code === '000000' ? '111111' : '000000'])->assertUnprocessable();
        $token = $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code])->assertOk()->json('token');
        $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code])->assertUnprocessable();

        $this->postJson('/api/password/reset', ['email' => $this->lucas->email, 'token' => $token, 'password' => 'nouveau-mdp'])->assertUnprocessable();
        $this->postJson('/api/password/reset', ['email' => $email, 'token' => $token, 'password' => 'nouveau-mdp'])->assertNoContent();
        $this->getJson('/api/user')->assertUnauthorized();
        $this->postJson('/api/password/reset', ['email' => $email, 'token' => $token, 'password' => 'encore-un-mdp'])->assertUnprocessable();
        $this->assertTrue(password_verify('nouveau-mdp', $this->awa->fresh()->password));
    }

    public function test_un_code_est_bloque_apres_cinq_essais_ou_dix_minutes(): void
    {
        Mail::fake();
        $email = $this->awa->email;
        $request = function () use ($email) {
            $this->postJson('/api/password/code', ['email' => $email])->assertNoContent();

            return Mail::sent(ResetCodeMail::class)->last()->code;
        };

        $code = $request();
        foreach (range(1, 5) as $ignored) {
            $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code === '000000' ? '111111' : '000000'])->assertUnprocessable();
        }
        $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code])->assertUnprocessable();

        $code = $request();
        $this->travel(11)->minutes();
        $this->postJson('/api/password/verify', ['email' => $email, 'code' => $code])->assertUnprocessable();
    }

    public function test_la_demo_est_isolee_des_vrais_comptes(): void
    {
        $guest = $this->postJson('/api/demo')->assertCreated()->assertJsonPath('is_guest', true)->assertJsonPath('push_key', null)->json('id');
        $guest = User::find($guest);
        $list = $this->actingAs($guest)->getJson('/api/conversations')->assertJsonCount(3)->assertJsonPath('0.unread_count', 2);

        $this->getJson("/api/users?search={$this->awa->username}")->assertJsonCount(0);
        $this->getJson('/api/users?search=awa')->assertJsonPath('0.is_demo', true);
        $this->postJson('/api/conversations', ['type' => 'direct', 'user_id' => $this->awa->id])->assertUnprocessable();
        $this->actingAs($this->awa)->getJson('/api/users?search=visiteur')->assertJsonCount(0);

        $id = $list->json('0.id');
        $sent = $this->send(Conversation::find($id), $guest)->assertCreated()->json('id');
        $this->postJson('/api/demo/reply', ['conversation_id' => $id, 'step' => 'read'])->assertOk();
        $this->assertSame($sent, collect($this->getJson("/api/conversations/$id")->json('members'))->firstWhere('is_demo', true)['last_read_message_id']);
        $this->postJson('/api/demo/reply', ['conversation_id' => $id, 'step' => 'reply'])->assertOk()->assertJsonPath('message.user.name', 'Awa Diallo');
        $this->actingAs($this->awa)->postJson('/api/demo/reply', ['conversation_id' => $id, 'step' => 'reply'])->assertForbidden();

        $this->travel(25)->hours();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/demo')->assertCreated();
        $this->assertModelMissing($guest);
        $this->assertSame(3, Conversation::count());
    }

    public function test_chiffrement_conforme_a_l_exemple_de_la_rfc_8291(): void
    {
        $push = new WebPush(self::PUBLIC_KEY, self::PRIVATE_KEY, 'mailto:a@b.fr');
        $pem = WebPush::privatePem(WebPush::decode(self::PRIVATE_KEY), WebPush::decode(self::PUBLIC_KEY));

        $this->assertSame(
            'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
            WebPush::encode($push->encrypt('When I grow up, I want to be a watermelon', WebPush::decode(self::DEVICE_KEY), WebPush::decode('BTBZMqHH6r4Tts7J_aSIgg'), $pem, WebPush::decode('DGv6ra1nlYgDCS1FRnbzlw'))),
        );
    }

    public function test_les_cles_de_notification_sont_reparees(): void
    {
        foreach ([[self::PUBLIC_KEY, self::PRIVATE_KEY], ['"'.self::PRIVATE_KEY.'" ', self::PUBLIC_KEY], ['tronquée', self::PRIVATE_KEY]] as [$public, $private]) {
            config(['services.webpush' => ['public_key' => $public, 'private_key' => $private, 'contact' => 'mailto:a@b.fr']]);
            $this->actingAs($this->awa)->getJson('/api/user')->assertJsonPath('push_key', self::PUBLIC_KEY);
        }
        config(['services.webpush' => ['public_key' => self::PUBLIC_KEY, 'private_key' => '', 'contact' => 'mailto:a@b.fr']]);
        $this->getJson('/api/user')->assertJsonPath('push_key', null);
    }

    public function test_une_panne_du_stockage_est_expliquee(): void
    {
        $client = new MockHandler([new AwsException('x', new AwsCommand('PutObject'), ['code' => 'NoSuchBucket'])]);
        config(['filesystems.disks.panne' => ['key' => 'k', 'secret' => 's', 'endpoint' => 'http://stockage.test', 'region' => 'eu', 'handler' => $client] + config('filesystems.disks.s3')]);
        Storage::set('panne', Storage::disk('panne'));
        config(['filesystems.default' => 'panne']);

        $this->actingAs($this->awa)->postJson('/api/user/avatar', ['avatar' => UploadedFile::fake()->image('moi.jpg')])
            ->assertStatus(503)->assertJsonPath('message', "Le stockage des fichiers a refusé l'opération (NoSuchBucket).");
        $this->assertNull($client->getLastCommand()['ACL']);
    }

    public function test_les_notifications_partent_aux_bonnes_personnes(): void
    {
        config(['services.webpush' => ['public_key' => self::PUBLIC_KEY, 'private_key' => self::PRIVATE_KEY, 'contact' => 'mailto:a@b.fr']]);
        $gone = 'https://updates.push.services.mozilla.com/wpush/ancien';
        Http::fake([$gone => Http::response('', 410), '*' => Http::response('', 201)]);
        $keys = ['p256dh' => self::DEVICE_KEY, 'auth' => 'BTBZMqHH6r4Tts7J_aSIgg'];

        $this->actingAs($this->lucas);
        foreach (['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.pirate.fr/x'] as $bad) {
            $this->postJson('/api/push', ['endpoint' => $bad, 'keys' => $keys])->assertUnprocessable();
        }
        foreach (['https://fcm.googleapis.com/fcm/send/abc', $gone] as $endpoint) {
            $this->postJson('/api/push', ['endpoint' => $endpoint, 'keys' => $keys])->assertNoContent();
        }

        $conversation = $this->direct();
        $this->send($conversation, $this->awa)->assertCreated();
        Http::assertSentCount(2);
        Http::assertSent(function (OutgoingRequest $request) {
            preg_match('/^vapid t=([^,]+), k=(.+)$/', $request->header('Authorization')[0], $parts);
            [$head, $claims, $signature] = explode('.', $parts[1]);

            return strlen(WebPush::decode($signature)) === 64 && json_decode(WebPush::decode($claims), true)['aud'] === 'https://fcm.googleapis.com';
        });
        $this->assertSame(1, PushSubscription::count(), 'Un appareil qui a retiré son autorisation est oublié.');

        $this->actingAs($this->lucas)->patchJson("/api/conversations/{$conversation->id}/settings", ['mute' => 'always'])->assertOk();
        $this->send($conversation, $this->awa)->assertCreated();
        Http::assertSentCount(2);
    }
}
