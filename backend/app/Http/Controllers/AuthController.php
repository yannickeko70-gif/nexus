<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): AccountResource
    {
        $request->merge([
            'username' => mb_strtolower((string) $request->input('username')),
            'email' => mb_strtolower((string) $request->input('email')),
        ]);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:60'],
            'username' => ['required', 'string', 'min:3', 'max:30', 'regex:/^[a-z0-9_.]+$/', 'unique:users'],
            'email' => ['required', 'string', 'email', 'max:255', 'unique:users'],
            'password' => ['required', 'string', 'max:72', Password::min(8)],
        ]);

        $user = User::create($data);
        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return new AccountResource($user);
    }

    public function login(Request $request): AccountResource
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);
        $data['email'] = mb_strtolower($data['email']);

        if (! Auth::guard('web')->attempt($data, remember: true)) {
            // Même message dans les deux cas : on ne révèle pas si l'adresse existe.
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        $request->session()->regenerate();

        return new AccountResource($request->user());
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
