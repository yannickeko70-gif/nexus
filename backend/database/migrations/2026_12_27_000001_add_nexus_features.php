<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    private const NEW_TABLES = ['blocks', 'push_subscriptions', 'password_codes'];

    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // member : vrai compte ; guest : visiteur de la démo ; bot : contact fictif de la démo.
            $table->string('kind', 10)->default('member')->index();
        });

        Schema::table('conversation_user', function (Blueprint $table) {
            $table->unsignedBigInteger('last_delivered_message_id')->nullable();
            $table->timestamp('pinned_at')->nullable();
            $table->timestamp('muted_until')->nullable();
        });
        DB::table('conversation_user')->update(['last_delivered_message_id' => DB::raw('last_read_message_id')]);

        Schema::table('attachments', function (Blueprint $table) {
            // Renseignés seulement pour un message vocal.
            $table->unsignedSmallInteger('duration')->nullable();
            $table->json('waveform')->nullable();
        });

        Schema::create('blocks', function (Blueprint $table) {
            $table->id();
            $table->foreignId('blocker_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('blocked_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['blocker_id', 'blocked_id']);
            $table->index('blocked_id');
        });

        Schema::create('push_subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('endpoint');
            $table->string('endpoint_hash', 64)->unique();
            $table->string('public_key', 120);
            $table->string('auth_token', 40);
            $table->timestamps();
        });

        Schema::create('password_codes', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('code_hash');
            $table->string('token_hash', 64)->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->timestamp('expires_at');
            $table->timestamps();
        });

        // Les comptes de la première version avaient un mot de passe public : ils deviennent de simples contacts de démo.
        foreach (DB::table('users')->where('email', 'like', '%@palabre.test')->get(['id', 'username']) as $user) {
            DB::table('users')->where('id', $user->id)->update([
                'kind' => 'bot',
                'email' => "{$user->username}@nexus.test",
                'password' => Hash::make(Str::random(40)),
                'remember_token' => null,
                'avatar_path' => null,
            ]);
            DB::table('sessions')->where('user_id', $user->id)->delete();
        }

        $this->protect();
    }

    public function down(): void
    {
        foreach (self::NEW_TABLES as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('attachments', fn (Blueprint $table) => $table->dropColumn(['duration', 'waveform']));
        Schema::table('conversation_user', fn (Blueprint $table) => $table->dropColumn(['last_delivered_message_id', 'pinned_at', 'muted_until']));
        Schema::table('users', function (Blueprint $table) {
            $table->dropIndex(['kind']);
            $table->dropColumn('kind');
        });
    }

    /** Voir la migration « protect_tables_on_supabase ». */
    private function protect(): void
    {
        if (DB::getDriverName() === 'pgsql') {
            foreach (self::NEW_TABLES as $table) {
                DB::statement("alter table \"$table\" enable row level security");
            }
        }
    }
};
