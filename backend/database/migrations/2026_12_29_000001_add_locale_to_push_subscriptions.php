<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('push_subscriptions', function (Blueprint $table) {
            // La langue des notifications suit celle de l'appareil.
            $table->string('locale', 2)->default('fr');
        });
    }

    public function down(): void
    {
        Schema::table('push_subscriptions', fn (Blueprint $table) => $table->dropColumn('locale'));
    }
};
