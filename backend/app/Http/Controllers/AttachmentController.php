<?php

namespace App\Http\Controllers;

use App\Models\Attachment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttachmentController extends Controller
{
    /** Les fichiers sont privés : seuls les membres de la conversation peuvent les ouvrir. */
    public function show(Request $request, Attachment $attachment): StreamedResponse
    {
        // Message éphémère arrivé à son terme : son fichier non plus n'existe plus.
        abort_unless($attachment->message, 404);
        Gate::authorize('view', $attachment->message->conversation);
        abort_unless(Storage::exists($attachment->path), 404);

        // Seules les images s'affichent dans la page ; tout le reste est téléchargé.
        $disposition = $attachment->isImage() && ! $request->boolean('download') ? 'inline' : 'attachment';

        return Storage::response($attachment->path, $attachment->name, [
            'Content-Type' => $attachment->mime,
            'Cache-Control' => 'private, max-age=86400',
            'X-Content-Type-Options' => 'nosniff',
        ], $disposition);
    }
}
