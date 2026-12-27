<?php

namespace App\Http\Controllers;

use App\Http\Resources\UserResource;
use App\Models\User;
use App\Services\ConversationService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class UserController extends Controller
{
    /** Recherche par nom ou pseudo. */
    public function index(Request $request): AnonymousResourceCollection
    {
        $me = $request->user();
        $data = $request->validate(['search' => ['required', 'string', 'min:2', 'max:60']]);
        $term = '%'.addcslashes(ltrim($data['search'], '@'), '%_\\').'%';

        return UserResource::collection(
            User::whereKeyNot($me->id)
                ->whereIn('kind', $me->contactKinds())
                ->whereDoesntHave('blockers', fn ($query) => $query->whereKey($me->id))
                ->whereDoesntHave('blocked', fn ($query) => $query->whereKey($me->id))
                ->where(fn ($query) => $query->whereLike('name', $term)->orWhereLike('username', $term))
                ->orderBy('name')
                ->limit(20)
                ->get()
        );
    }

    public function blocked(Request $request): AnonymousResourceCollection
    {
        return UserResource::collection($request->user()->blocked()->orderBy('name')->get());
    }

    public function block(Request $request, User $user, ConversationService $conversations): Response
    {
        abort_if($user->is($request->user()), 422);
        $request->user()->blocked()->syncWithoutDetaching([$user->id]);
        $conversations->refreshDirect($request->user(), $user);

        return response()->noContent();
    }

    public function unblock(Request $request, User $user, ConversationService $conversations): Response
    {
        $request->user()->blocked()->detach($user->id);
        $conversations->refreshDirect($request->user(), $user);

        return response()->noContent();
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
