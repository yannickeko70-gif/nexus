<?php

namespace Database\Seeders;

use App\Services\DemoService;
use Illuminate\Database\Seeder;

/** Crée les contacts fictifs de la démo. Aucun compte avec un mot de passe connu n'est créé. */
class DatabaseSeeder extends Seeder
{
    public function run(DemoService $demo): void
    {
        $demo->contacts();
    }
}
