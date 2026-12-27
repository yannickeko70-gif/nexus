<?php

namespace App\Http\Controllers;

use App\Services\DemoService;
use App\Services\MessageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

/**
 * Appelé chaque jour par Vercel (voir « crons » dans vercel.json).
 *
 * Ces requêtes évitent que Supabase mette le projet gratuit en pause après 7 jours sans activité,
 * et font le ménage. L'adresse est publique : elle n'accepte rien et ne révèle rien.
 */
class DailyController extends Controller
{
    public function __invoke(MessageService $messages, DemoService $demo): JsonResponse
    {
        $messages->purgeExpired();
        $demo->cleanUp();
        DB::table('password_codes')->where('expires_at', '<', now()->subDay())->delete();
        DB::table('sessions')->where('last_activity', '<', now()->subMinutes((int) config('session.lifetime'))->getTimestamp())->delete();
        DB::table('cache')->where('expiration', '<', now()->getTimestamp())->delete();

        return response()->json(['ok' => true])->header('Cache-Control', 'no-store');
    }
}
