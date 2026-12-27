<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->boolean('hide_last_seen')->default(false);
            $table->boolean('hide_read')->default(false);
        });

        Schema::table('conversations', function (Blueprint $table) {
            $table->string('avatar_path')->nullable();
            $table->string('description', 300)->nullable();
        });

        Schema::table('messages', function (Blueprint $table) {
            $table->boolean('forwarded')->default(false);
        });

        Schema::create('stars', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('message_id')->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['user_id', 'message_id']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('alter table "stars" enable row level security');
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('stars');
        Schema::table('messages', fn (Blueprint $table) => $table->dropColumn('forwarded'));
        Schema::table('conversations', fn (Blueprint $table) => $table->dropColumn(['avatar_path', 'description']));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn(['hide_last_seen', 'hide_read']));
    }
};
