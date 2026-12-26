<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class ProfileController extends Controller
{
    public function show(Request $request): AccountResource
    {
        return new AccountResource($request->user());
    }

    public function update(Request $request): AccountResource
    {
        $user = $request->user();
        $request->merge(['username' => mb_strtolower((string) $request->input('username'))]);

        $user->update($request->validate([
            'name' => ['required', 'string', 'max:60'],
            'username' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_.]+$/', Rule::unique('users')->ignore($user)],
            'bio' => ['nullable', 'string', 'max:160'],
        ]));

        return new AccountResource($user);
    }

    public function updateAvatar(Request $request): AccountResource
    {
        $request->validate(['avatar' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048']]);

        $user = $request->user();
        $previous = $user->avatar_path;
        $user->update(['avatar_path' => $request->file('avatar')->store('avatars')]);

        if ($previous) {
            Storage::delete($previous);
        }

        return new AccountResource($user);
    }

    public function updatePassword(Request $request): Response
    {
        $data = $request->validate([
            'current_password' => ['required', 'string', 'current_password:web'],
            'password' => ['required', 'string', 'max:72', Password::min(8)],
        ]);

        $request->user()->update(['password' => $data['password']]);

        return response()->noContent();
    }
}
