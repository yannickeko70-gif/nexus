<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class TrackLastSeen
{
    /** Note la dernière activité, au plus une fois par minute pour ne pas écrire à chaque requête. */
    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);
        $user = $request->user();

        if ($user && ($user->last_seen_at === null || $user->last_seen_at->lt(now()->subMinute()))) {
            $user->newQuery()->whereKey($user->id)->toBase()->update(['last_seen_at' => now()]);
        }

        return $response;
    }
}
