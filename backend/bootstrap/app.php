<?php

use App\Http\Middleware\SetLocale;
use App\Http\Middleware\TrackLastSeen;
use App\Support\StorageError;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use League\Flysystem\FilesystemException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withBroadcasting(
        __DIR__.'/../routes/channels.php',
        ['prefix' => 'api', 'middleware' => ['api', 'auth:sanctum']],
    )
    ->withMiddleware(function (Middleware $middleware): void {
        // L'interface se connecte avec un cookie de session (Sanctum), jamais avec un jeton lisible en JavaScript.
        $middleware->statefulApi();
        // En ligne, l'adresse réelle du visiteur arrive par le proxy de l'hébergeur (TRUSTED_PROXIES=* sur Vercel).
        $middleware->trustProxies(at: getenv('TRUSTED_PROXIES') ?: null);
        // API seule : pas de page de connexion vers laquelle rediriger.
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->prependToGroup('api', SetLocale::class);
        $middleware->appendToGroup('api', TrackLastSeen::class);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        // Panne du stockage : on affiche le motif (sans secret) au lieu d'une erreur 500 muette.
        $exceptions->render(fn (FilesystemException $error) => response()->json([
            'message' => __("Le stockage des fichiers a refusé l'opération (:code).", ['code' => StorageError::code($error)]),
        ], 503));
        $exceptions->shouldRenderJsonWhen(
            fn (Request $request) => $request->is('api', 'api/*') || $request->expectsJson(),
        );
    })->create();
