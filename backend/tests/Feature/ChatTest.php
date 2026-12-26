<?php

namespace Tests\Feature;

use App\Events\ConversationRead;
use App\Events\ConversationRemoved;
use App\Events\MessageCreated;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ChatTest extends TestCase
{
    use RefreshDatabase;

    private User $awa;

    private User $lucas;

    private User $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        [$this->awa, $this->lucas, $this->stranger] = User::factory(3)->create()->all();
    }

    private function direct(): Conversation
    {
        return app(ConversationService::class)->direct($this->awa, $this->lucas);
    }

    private function group(): Conversation
    {
        return app(ConversationService::class)->group($this->awa, 'Équipe', [$this->lucas->id]);
    }

    private function message(Conversation $conversation, User $author, string $body = 'Bonjour'): Message
    {
        return $conversation->messages()->create(['user_id' => $author->id, 'body' => $body]);
    }

    public function test_une_seule_conversation_privee_par_paire(): void
    {
        $first = $this->actingAs($this->awa)->postJson('/api/conversations', ['type' => 'direct', 'user_id' => $this->lucas->id])->assertSuccessful()->json('id');
        $second = $this->actingAs($this->lucas)->postJson('/api/conversations', ['type' => 'direct', 'user_id' => $this->awa->id])->assertSuccessful()->json('id');

        $this->assertSame($first, $second);
        $this->postJson('/api/conversations', ['type' => 'direct', 'user_id' => $this->lucas->id])->assertUnprocessable();
    }

    public function test_une_conversation_vide_reste_invisible_pour_le_destinataire(): void
    {
        $conversation = $this->direct();
        $this->actingAs($this->awa)->getJson('/api/conversations')->assertJsonCount(1);
        $this->actingAs($this->lucas)->getJson('/api/conversations')->assertJsonCount(0);

        $this->message($conversation, $this->awa);
        $this->getJson('/api/conversations')->assertJsonCount(1)->assertJsonPath('0.unread_count', 1);
    }

    public function test_envoyer_un_message_previent_tous_les_membres(): void
    {
        Event::fake([MessageCreated::class]);
        $conversation = $this->direct();

        $this->actingAs($this->awa)
            ->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'Salut !'])
            ->assertCreated()->assertJsonPath('body', 'Salut !')->assertJsonMissingPath('user.email');

        Event::assertDispatched(MessageCreated::class, fn ($event) => $event->recipients === [$this->awa->id, $this->lucas->id]
            && $event->payload['message']['body'] === 'Salut !');
    }

    public function test_un_message_trop_long_pour_pusher_est_annonce_par_sa_reference(): void
    {
        $long = new MessageCreated([1], ['message' => ['id' => 7, 'body' => str_repeat('é', 4000)]]);
        $short = new MessageCreated([1], ['message' => ['id' => 8, 'body' => 'Court']]);
        $this->assertSame(['message_id' => 7], $long->broadcastWith());
        $this->assertSame('Court', $short->broadcastWith()['message']['body']);

        $message = $this->message($this->direct(), $this->awa);
        $this->actingAs($this->lucas)->getJson("/api/messages/{$message->id}")->assertOk()->assertJsonPath('body', 'Bonjour');
        $this->actingAs($this->stranger)->getJson("/api/messages/{$message->id}")->assertForbidden();
    }

    public function test_renvoyer_le_meme_message_ne_cree_pas_de_doublon(): void
    {
        $conversation = $this->direct();
        $data = ['body' => 'Une fois', 'client_id' => (string) Str::uuid()];
        $this->actingAs($this->awa);

        $first = $this->postJson("/api/conversations/{$conversation->id}/messages", $data)->json('id');
        $second = $this->postJson("/api/conversations/{$conversation->id}/messages", $data)->json('id');

        $this->assertSame($first, $second);
        $this->assertDatabaseCount('messages', 1);
    }

    public function test_un_message_vide_est_refuse(): void
    {
        $url = "/api/conversations/{$this->direct()->id}/messages";
        $this->actingAs($this->awa)->postJson($url, ['body' => '   '])->assertJsonValidationErrorFor('body');
        $this->postJson($url, ['body' => str_repeat('a', 4001)])->assertJsonValidationErrorFor('body');
        $this->postJson($url, ['body' => str_repeat("a\r\n", 1500).'b'])->assertCreated()->assertJsonPath('body', str_repeat("a\n", 1500).'b');
    }

    public function test_une_personne_exterieure_ne_peut_rien_lire_ni_faire(): void
    {
        $conversation = $this->direct();
        $message = $this->message($conversation, $this->awa);
        $file = $message->attachments()->create(['path' => 'x', 'name' => 'x.png', 'mime' => 'image/png', 'size' => 1]);
        $this->actingAs($this->stranger);

        $this->getJson("/api/conversations/{$conversation->id}")->assertForbidden();
        $this->getJson("/api/conversations/{$conversation->id}/messages")->assertForbidden();
        $this->postJson("/api/conversations/{$conversation->id}/messages", ['body' => 'Coucou'])->assertForbidden();
        $this->postJson("/api/conversations/{$conversation->id}/read", ['message_id' => $message->id])->assertForbidden();
        $this->patchJson("/api/messages/{$message->id}", ['body' => 'Piraté'])->assertForbidden();
        $this->deleteJson("/api/messages/{$message->id}")->assertForbidden();
        $this->postJson("/api/messages/{$message->id}/reactions", ['emoji' => '👍'])->assertForbidden();
        $this->getJson("/api/attachments/{$file->id}")->assertForbidden();
        $this->getJson('/api/conversations')->assertJsonCount(0);
    }

    public function test_seul_l_auteur_modifie_son_message(): void
    {
        $message = $this->message($this->direct(), $this->awa);
        $this->actingAs($this->lucas)->patchJson("/api/messages/{$message->id}", ['body' => 'Non'])->assertForbidden();

        $response = $this->actingAs($this->awa)->patchJson("/api/messages/{$message->id}", ['body' => 'Corrigé'])->assertOk();
        $this->assertSame('Corrigé', $response->json('body'));
        $this->assertNotNull($response->json('edited_at'));
    }

    public function test_supprimer_efface_le_contenu_et_les_fichiers(): void
    {
        $conversation = $this->direct();
        $id = $this->actingAs($this->awa)->postJson("/api/conversations/{$conversation->id}/messages", [
            'body' => 'Secret', 'files' => [UploadedFile::fake()->image('photo.png', 40, 30)],
        ])->assertCreated()->assertJsonPath('attachments.0.width', 40)->json('id');
        $path = Message::find($id)->attachments()->value('path');
        Storage::assertExists($path);

        $this->deleteJson("/api/messages/$id")->assertOk()
            ->assertJsonPath('deleted', true)->assertJsonPath('body', null)->assertJsonCount(0, 'attachments');
        Storage::assertMissing($path);
        $this->patchJson("/api/messages/$id", ['body' => 'Retour'])->assertForbidden();
    }

    public function test_les_fichiers_dangereux_ou_trop_lourds_sont_refuses(): void
    {
        $url = "/api/conversations/{$this->direct()->id}/messages";
        $this->actingAs($this->awa);

        // De vrais fichiers : le type doit être déduit du contenu, pas du nom.
        foreach (['image.svg' => '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>', 'photo.png' => '<?php echo 1;'] as $name => $content) {
            $path = tempnam(sys_get_temp_dir(), 'chat');
            file_put_contents($path, $content);
            $this->postJson($url, ['files' => [new UploadedFile($path, $name, 'image/png', test: true)]])->assertUnprocessable();
        }
        $this->postJson($url, ['files' => [UploadedFile::fake()->create('gros.pdf', 4097, 'application/pdf')]])->assertUnprocessable();
        $this->postJson($url, ['files' => [
            UploadedFile::fake()->create('a.pdf', 2100, 'application/pdf'), UploadedFile::fake()->create('b.pdf', 2100, 'application/pdf'),
        ]])->assertJsonValidationErrorFor('files');
        $this->assertDatabaseCount('attachments', 0);
    }

    public function test_les_documents_sont_telecharges_et_les_images_affichees(): void
    {
        $conversation = $this->direct();
        $this->actingAs($this->awa)->postJson("/api/conversations/{$conversation->id}/messages", ['files' => [
            UploadedFile::fake()->image('été.png'), UploadedFile::fake()->createWithContent('notes.txt', 'Bonjour à tous'),
        ]])->assertCreated();
        [$image, $text] = Message::first()->attachments->all();

        $this->assertStringStartsWith('inline', $this->get("/api/attachments/{$image->id}")->assertOk()->headers->get('content-disposition'));
        $this->assertStringStartsWith('attachment', $this->get("/api/attachments/{$text->id}")->assertOk()->headers->get('content-disposition'));
    }

    public function test_une_reaction_s_ajoute_puis_se_retire(): void
    {
        $message = $this->message($this->direct(), $this->awa);
        $url = "/api/messages/{$message->id}/reactions";

        $this->actingAs($this->lucas)->postJson($url, ['emoji' => '🔥'])->assertOk()->assertJsonPath('reactions.0.user_ids', [$this->lucas->id]);
        $this->postJson($url, ['emoji' => '🔥'])->assertOk()->assertJsonCount(0, 'reactions');
        $this->postJson($url, ['emoji' => 'n\'importe quoi'])->assertUnprocessable();
    }

    public function test_repondre_seulement_dans_la_meme_conversation(): void
    {
        $conversation = $this->direct();
        $message = $this->message($conversation, $this->lucas, 'Question ?');
        $elsewhere = $this->message($this->group(), $this->lucas);
        $url = "/api/conversations/{$conversation->id}/messages";

        $this->actingAs($this->awa)->postJson($url, ['body' => 'Oui', 'reply_to_id' => $message->id])
            ->assertCreated()->assertJsonPath('reply_to.body', 'Question ?');
        $this->postJson($url, ['body' => 'Oui', 'reply_to_id' => $elsewhere->id])->assertUnprocessable();
    }

    public function test_lire_remet_le_compteur_a_zero_et_ne_recule_jamais(): void
    {
        Event::fake([ConversationRead::class]);
        $conversation = $this->direct();
        $first = $this->message($conversation, $this->awa);
        $last = $this->message($conversation, $this->awa);
        $this->actingAs($this->lucas);

        $this->getJson("/api/conversations/{$conversation->id}")->assertJsonPath('unread_count', 2);
        $this->postJson("/api/conversations/{$conversation->id}/read", ['message_id' => $last->id])->assertNoContent();
        $this->postJson("/api/conversations/{$conversation->id}/read", ['message_id' => $first->id])->assertNoContent();
        $this->getJson("/api/conversations/{$conversation->id}")->assertJsonPath('unread_count', 0);
        Event::assertDispatchedTimes(ConversationRead::class, 1);
    }

    public function test_les_messages_sont_pagines(): void
    {
        $conversation = $this->direct();
        foreach (range(1, 35) as $number) {
            $this->message($conversation, $this->awa, "Message $number");
        }
        $this->actingAs($this->lucas);

        $page = $this->getJson("/api/conversations/{$conversation->id}/messages")->assertJsonCount(30, 'data')->assertJsonPath('data.0.body', 'Message 35');
        $this->getJson("/api/conversations/{$conversation->id}/messages?before={$page->json('next_before')}")
            ->assertJsonCount(5, 'data')->assertJsonPath('next_before', null);
    }

    public function test_seul_un_administrateur_gere_le_groupe(): void
    {
        $group = $this->group();
        $url = "/api/conversations/{$group->id}";

        $this->actingAs($this->lucas)->patchJson($url, ['name' => 'Pris'])->assertForbidden();
        $this->postJson("$url/members", ['user_ids' => [$this->stranger->id]])->assertForbidden();
        $this->deleteJson("$url/members/{$this->awa->id}")->assertForbidden();

        $this->actingAs($this->awa)->patchJson($url, ['name' => 'Nouveau nom'])->assertOk()->assertJsonPath('name', 'Nouveau nom');
        $this->postJson("$url/members", ['user_ids' => [$this->stranger->id]])->assertOk()->assertJsonCount(3, 'members');
        $this->patchJson("$url/members/{$this->awa->id}", ['role' => 'member'])->assertJsonValidationErrorFor('role');

        $message = $this->message($group, $this->lucas);
        $this->deleteJson("/api/messages/{$message->id}")->assertOk();
    }

    public function test_quitter_un_groupe(): void
    {
        Event::fake([ConversationRemoved::class]);
        $group = $this->group();

        $this->actingAs($this->awa)->deleteJson("/api/conversations/{$group->id}/members/{$this->awa->id}")->assertNoContent();
        $this->getJson("/api/conversations/{$group->id}")->assertForbidden();
        $this->assertTrue($group->hasAdmin($this->lucas), 'Le plus ancien membre devient administrateur.');
        Event::assertDispatched(ConversationRemoved::class, fn ($event) => $event->recipients === [$this->awa->id]);

        $this->actingAs($this->lucas)->deleteJson("/api/conversations/{$group->id}/members/{$this->lucas->id}")->assertNoContent();
        $this->assertModelMissing($group);
    }

    public function test_on_ne_quitte_pas_une_conversation_privee(): void
    {
        $conversation = $this->direct();
        $this->actingAs($this->awa)->deleteJson("/api/conversations/{$conversation->id}/members/{$this->awa->id}")->assertForbidden();
    }
}
