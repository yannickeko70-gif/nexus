<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class UserController extends Controller
{
    /** Recherche par nom ou pseudo. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate(['search' => ['required', 'string', 'min:2', 'max:60']]);
        $term = '%'.addcslashes(ltrim($data['search'], '@'), '%_\\').'%';

        return UserResource::collection(
            User::whereKeyNot($request->user()->id)
                ->where(fn ($query) => $query->whereLike('name', $term)->orWhereLike('username', $term))
                ->orderBy('name')
                ->limit(20)
                ->get()
        );
    }

    public function avatar(User $user): StreamedResponse
    {
        abort_unless($user->avatar_path && Storage::exists($user->avatar_path), 404);

        return Storage::response($user->avatar_path, headers: [
            'Cache-Control' => 'private, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
