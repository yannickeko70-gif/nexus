<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const NEW_TABLES = ['poll_votes', 'poll_options', 'polls', 'mentions', 'link_previews'];

    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->text('two_factor_secret')->nullable();
            $table->timestamp('two_factor_confirmed_at')->nullable();
            $table->text('two_factor_recovery')->nullable();
            $table->unsignedBigInteger('two_factor_last_step')->nullable();
        });
        // Le cookie « se souvenir de moi », commun à tous les appareils, laisse la place à une session par appareil.
        DB::table('users')->update(['remember_token' => null]);

        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->string('device', 64)->nullable()->index();
        });

        Schema::table('conversations', function (Blueprint $table) {
            $table->string('invite_token', 32)->nullable()->unique();
            $table->unsignedBigInteger('pinned_message_id')->nullable();
            $table->unsignedInteger('message_ttl')->nullable();
        });

        Schema::table('conversation_user', function (Blueprint $table) {
            $table->string('theme', 20)->nullable();
            $table->string('wallpaper', 20)->nullable();
        });

        Schema::table('messages', function (Blueprint $table) {
            $table->timestamp('expires_at')->nullable()->index();
        });

        Schema::create('polls', function (Blueprint $table) {
            $table->id();
            $table->foreignId('message_id')->unique()->constrained()->cascadeOnDelete();
            $table->boolean('multiple')->default(false);
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('poll_options', function (Blueprint $table) {
            $table->id();
            $table->foreignId('poll_id')->constrained()->cascadeOnDelete();
            $table->string('text', 100);
        });

        Schema::create('poll_votes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('poll_option_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->unique(['poll_option_id', 'user_id']);
            $table->index('user_id');
        });

        Schema::create('mentions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('message_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            // Le pseudo tel qu'il est écrit dans le message : la personne peut en changer ensuite.
            $table->string('username', 30);
            $table->unique(['message_id', 'user_id']);
            $table->index(['user_id', 'message_id']);
        });

        Schema::create('link_previews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('message_id')->unique()->constrained()->cascadeOnDelete();
            $table->text('url');
            $table->string('site', 100);
            $table->string('title', 200);
            $table->string('description', 300)->nullable();
            $table->string('image_path')->nullable();
            $table->string('image_mime', 30)->nullable();
            $table->timestamps();
        });

        // Voir la migration « protect_tables_on_supabase ».
        if (DB::getDriverName() === 'pgsql') {
            foreach (self::NEW_TABLES as $table) {
                DB::statement("alter table \"$table\" enable row level security");
            }
        }
    }

    public function down(): void
    {
        foreach (self::NEW_TABLES as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('messages', function (Blueprint $table) {
            $table->dropIndex(['expires_at']);
            $table->dropColumn('expires_at');
        });
        Schema::table('conversation_user', fn (Blueprint $table) => $table->dropColumn(['theme', 'wallpaper']));
        Schema::table('conversations', function (Blueprint $table) {
            $table->dropUnique(['invite_token']);
            $table->dropColumn(['invite_token', 'pinned_message_id', 'message_ttl']);
        });
        Schema::table('push_subscriptions', function (Blueprint $table) {
            $table->dropIndex(['device']);
            $table->dropColumn('device');
        });
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['two_factor_secret', 'two_factor_confirmed_at', 'two_factor_recovery', 'two_factor_last_step']));
    }
};
