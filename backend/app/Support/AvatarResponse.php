<?php

namespace App\Support;

use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AvatarResponse
{
    /** L'adresse change à chaque nouvelle photo : le navigateur peut donc la garder longtemps. */
    public static function make(?string $path): StreamedResponse
    {
        abort_unless($path && Storage::exists($path), 404);

        return Storage::response($path, headers: [
            'Cache-Control' => 'private, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
