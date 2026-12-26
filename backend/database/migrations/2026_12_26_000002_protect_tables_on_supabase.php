<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Supabase peut publier chaque table par une API ouverte. Avec la « Row Level Security » et aucune règle,
 * cette API ne montre rien. Laravel n'est pas concerné : il se connecte en propriétaire des tables.
 * À refaire pour chaque nouvelle table.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->each('enable');
    }

    public function down(): void
    {
        $this->each('disable');
    }

    private function each(string $action): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        foreach (DB::select('select tablename from pg_tables where schemaname = current_schema() and tableowner = current_user') as $table) {
            DB::statement("alter table \"{$table->tablename}\" $action row level security");
        }
    }
};
