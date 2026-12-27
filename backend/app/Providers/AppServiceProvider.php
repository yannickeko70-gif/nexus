<?php

namespace App\Providers;

use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        JsonResource::withoutWrapping();

        // Signale en développement les requêtes SQL répétées (N+1) et les champs oubliés.
        Model::shouldBeStrict(! $this->app->isProduction());

        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by(mb_strtolower((string) $request->input('email', $request->user()?->email)).'|'.$request->ip()),
            Limit::perMinute(30)->by($request->ip()),
        ]);
        RateLimiter::for('register', fn (Request $request) => Limit::perHour(20)->by($request->ip()));
        RateLimiter::for('demo', fn (Request $request) => Limit::perHour(15)->by($request->ip()));
        RateLimiter::for('password-code', fn (Request $request) => [
            Limit::perMinutes(15, 3)->by(mb_strtolower((string) $request->input('email'))),
            Limit::perHour(20)->by($request->ip()),
        ]);
        RateLimiter::for('password-verify', fn (Request $request) => Limit::perMinute(10)->by($request->ip()));
        RateLimiter::for('search', fn (Request $request) => Limit::perMinute(60)->by($request->user()->id));
        RateLimiter::for('messages', fn (Request $request) => Limit::perMinute(90)->by($request->user()->id));
    }
}
