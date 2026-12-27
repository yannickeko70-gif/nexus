<?php

namespace App\Providers;

use App\Http\Controllers\AuthController;
use Aws\CommandInterface;
use Aws\Middleware;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        JsonResource::withoutWrapping();

        Storage::extend('supabase', function ($app, array $config) {
            $disk = $app['filesystem']->createS3Driver($config);
            // Laravel joint des droits « ACL » à chaque fichier ; Supabase ne les accepte pas, le bucket privé suffit.
            $disk->getClient()->getHandlerList()->appendInit(Middleware::mapCommand(function (CommandInterface $command) {
                unset($command['ACL']);

                return $command;
            }), 'without-acl');

            return $disk;
        });

        // Signale en développement les requêtes SQL répétées (N+1) et les champs oubliés.
        Model::shouldBeStrict(! $this->app->isProduction());

        RateLimiter::for('login', fn (Request $request) => [
            Limit::perMinute(5)->by(mb_strtolower((string) $request->input('email', $request->user()?->email)).'|'.$request->ip()),
            Limit::perMinute(30)->by($request->ip()),
        ]);
        // 6 chiffres : le nombre d'essais doit rester faible, quelle que soit l'adresse IP.
        RateLimiter::for('two-factor', function (Request $request) {
            $id = $request->session()->get(AuthController::PENDING)['id'] ?? $request->user()?->id;

            return $id ? [Limit::perMinute(5)->by("minute:$id"), Limit::perHour(20)->by("heure:$id")] : Limit::perMinute(10)->by($request->ip());
        });
        RateLimiter::for('invites', fn (Request $request) => Limit::perMinute(30)->by($request->ip()));
        RateLimiter::for('previews', fn (Request $request) => Limit::perMinute(15)->by($request->user()->id));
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
