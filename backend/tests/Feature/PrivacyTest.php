<?php

namespace Tests\Feature;

use App\Events\ConversationRead;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PrivacyTest extends TestCase
{
    use RefreshDatabase;

    private User $awa;

    private User $lucas;

    private User $stranger;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake();
        config(['sanctum.stateful' => ['nexus.test']]);
        $this->withHeader('Origin', 'https://nexus.test');
        [$this->awa, $this->lucas, $this->stranger] = User::factory(3)->create()->all();
    }

    private function direct(User $with): Conversation
    {
        return app(ConversationService::class)->direct($this->awa, $with);
    }

    private function group(): Conversation
    {
        return app(ConversationService::class)->group($this->awa, 'Équipe', [$this->lucas->id]);
    }

    private function send(Conversation $conversation, User $author, array $data = ['body' => 'Bonjour']): Message
    {
        return Message::find($this->actingAs($author)->postJson("/api/conversations/{$conversation->id}/messages", $data)->assertCreated()->json('id'));
    }

    private function memberSeenBy(User $viewer, Conversation $conversation, User $member): array
    {
        return collect($this->actingAs($viewer)->getJson("/api/conversations/{$conversation->id}")->json('members'))->firstWhere('id', $member->id);
    }

    public function test_masquer_ses_lectures_vaut_dans_les_deux_sens(): void
    {
        $conversation = $this->direct($this->lucas);
        $message = $this->send($conversation, $this->awa);
        $this->actingAs($this->lucas)->patchJson('/api/user/privacy', ['hide_read' => true])->assertOk()->assertJsonPath('hide_read', true);

        Event::fake([ConversationRead::class]);
        $this->postJson("/api/conversations/{$conversation->id}/read", ['message_id' => $message->id])->assertNoContent();
        Event::assertDispatched(ConversationRead::class, fn ($event) => $event->recipients === [$this->lucas->id]);

        $seen = $this->memberSeenBy($this->awa, $conversation, $this->lucas);
        $this->assertNull($seen['last_read_message_id']);
        $this->assertFalse($seen['read_receipts']);
        $this->assertSame($message->id, $seen['last_delivered_message_id']);
        $this->assertNull($this->memberSeenBy($this->lucas, $conversation, $this->awa)['last_read_message_id']);
        $this->assertSame($message->id, $this->memberSeenBy($this->lucas, $conversation, $this->lucas)['last_read_message_id']);
    }

    public function test_masquer_sa_presence(): void
    {
        $this->lucas->update(['last_seen_at' => now()]);
        $conversation = $this->direct($this->lucas);
        $this->assertNotNull($this->memberSeenBy($this->awa, $conversation, $this->lucas)['last_seen_at']);

        $this->actingAs($this->lucas)->patchJson('/api/user/privacy', ['hide_last_seen' => true])->assertOk();
        $this->assertNull($this->memberSeenBy($this->awa, $conversation, $this->lucas)['last_seen_at']);
    }

    public function test_transferer_copie_les_fichiers(): void
    {
        $source = $this->send($this->direct($this->lucas), $this->lucas, ['body' => 'Regarde', 'files' => [UploadedFile::fake()->image('photo.png')]]);
        $target = $this->group();
        $forbidden = app(ConversationService::class)->direct($this->lucas, $this->stranger);

        $this->actingAs($this->awa)->postJson("/api/messages/{$source->id}/forward", ['conversation_ids' => [$target->id, $forbidden->id]])->assertForbidden();
        $this->assertSame(0, Message::where('forwarded', true)->count());

        $this->postJson("/api/messages/{$source->id}/forward", ['conversation_ids' => [$target->id]])->assertOk()
            ->assertJsonPath('0.forwarded', true)->assertJsonPath('0.body', 'Regarde')->assertJsonPath('0.user.id', $this->awa->id)->assertJsonCount(1, '0.attachments');
        $this->actingAs($this->lucas)->deleteJson("/api/messages/{$source->id}")->assertOk();
        Storage::assertExists(Message::firstWhere('forwarded', true)->attachments->first()->path);

        $this->actingAs($this->stranger)->postJson("/api/messages/{$source->id}/forward", ['conversation_ids' => [$target->id]])->assertForbidden();
    }

    public function test_les_messages_importants_restent_prives(): void
    {
        $group = $this->group();
        $message = $this->send($group, $this->lucas);
        $this->actingAs($this->awa)->postJson("/api/messages/{$message->id}/star")->assertNoContent();
        $this->postJson("/api/messages/{$message->id}/star")->assertNoContent();
        $this->getJson('/api/stars')->assertJsonCount(1)->assertJsonPath('0.id', $message->id);
        $this->actingAs($this->lucas)->getJson('/api/stars')->assertJsonCount(0);
        $this->actingAs($this->stranger)->postJson("/api/messages/{$message->id}/star")->assertForbidden();

        $this->actingAs($this->awa)->deleteJson("/api/messages/{$message->id}/star")->assertNoContent();
        $this->getJson('/api/stars')->assertJsonCount(0);
    }

    public function test_medias_partages(): void
    {
        $conversation = $this->direct($this->lucas);
        $this->send($conversation, $this->awa, ['files' => [UploadedFile::fake()->image('a.png'), UploadedFile::fake()->create('b.pdf', 10, 'application/pdf')]]);
        $this->send($conversation, $this->awa, ['files' => [UploadedFile::fake()->create('v.m4a', 10, 'audio/mp4')], 'voice' => ['duration' => 3]]);
        $url = "/api/conversations/{$conversation->id}/media?type=";

        $this->getJson("{$url}images")->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'a.png')->assertJsonPath('next_before', null);
        $this->getJson("{$url}files")->assertJsonCount(1, 'data')->assertJsonPath('data.0.name', 'b.pdf');
        $this->getJson("{$url}voices")->assertJsonCount(1, 'data')->assertJsonPath('data.0.voice.duration', 3);
        $this->actingAs($this->stranger)->getJson("{$url}images")->assertForbidden();
    }

    public function test_photo_et_description_du_groupe(): void
    {
        $group = $this->group();
        $url = "/api/conversations/{$group->id}";
        $photo = fn () => ['avatar' => UploadedFile::fake()->image('g.jpg')];
        $this->actingAs($this->lucas)->postJson("$url/avatar", $photo())->assertForbidden();

        $avatar = $this->actingAs($this->awa)->postJson("$url/avatar", $photo())->assertOk()->json('avatar_url');
        $this->patchJson($url, ['description' => 'Le groupe du projet'])->assertOk()->assertJsonPath('description', 'Le groupe du projet')->assertJsonPath('name', 'Équipe');
        $this->patchJson($url, ['name' => ''])->assertUnprocessable();
        $this->actingAs($this->lucas)->get($avatar)->assertOk();
        $this->actingAs($this->stranger)->getJson($avatar)->assertForbidden();
    }

    public function test_supprimer_son_compte(): void
    {
        $this->awa->update(['password' => 'mon-secret']);
        $direct = $this->direct($this->lucas);
        $this->send($direct, $this->awa, ['files' => [UploadedFile::fake()->image('a.png')]]);
        $group = $this->group();
        $own = $this->send($group, $this->awa, ['files' => [UploadedFile::fake()->image('b.png')]]);
        $kept = $this->send($group, $this->lucas);
        $path = $own->attachments()->value('path');

        $this->actingAs($this->awa)->deleteJson('/api/user', ['password' => 'faux'])->assertJsonValidationErrorFor('password');
        $this->deleteJson('/api/user', ['password' => 'mon-secret'])->assertNoContent();

        $this->assertModelMissing($this->awa);
        $this->assertModelMissing($direct);
        $this->assertModelMissing($own);
        $this->assertModelExists($kept);
        $this->assertTrue($group->hasAdmin($this->lucas));
        Storage::assertMissing($path);
        $this->assertSame([], Storage::allFiles());
    }
}
