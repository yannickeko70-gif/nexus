<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use App\Models\User;
use App\Services\TwoFactorService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public const PENDING = 'two_factor';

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
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return new AccountResource($user);
    }

    public function login(Request $request): AccountResource|JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
        ]);
        $data['email'] = mb_strtolower($data['email']);

        $guard = Auth::guard('web');
        if (! $guard->validate($data)) {
            // Même message dans les deux cas : on ne révèle pas si l'adresse existe.
            throw ValidationException::withMessages(['email' => __('auth.failed')]);
        }

        $user = $guard->getLastAttempted();
        if ($user->hasTwoFactor()) {
            // Mot de passe juste, mais personne n'est connecté avant le second code.
            $request->session()->regenerate();
            $request->session()->put(self::PENDING, ['id' => $user->id, 'until' => now()->addMinutes(10)->getTimestamp()]);

            return response()->json(['two_factor' => true], 202);
        }

        return $this->enter($request, $user);
    }

    /** Second temps de la connexion : code de l'application, ou code de secours. */
    public function code(Request $request, TwoFactorService $twoFactor): AccountResource
    {
        $code = $request->validate(['code' => ['required', 'string', 'max:20']])['code'];
        $pending = $request->session()->get(self::PENDING);
        $user = $pending && $pending['until'] > now()->getTimestamp() ? User::find($pending['id']) : null;

        if (! $user?->hasTwoFactor()) {
            throw ValidationException::withMessages(['expired' => __('Cette connexion a expiré. Entre à nouveau ton mot de passe.')]);
        }
        if (! $twoFactor->check($user, $code)) {
            throw ValidationException::withMessages(['code' => __("Ce code n'est pas le bon, ou il a déjà servi.")]);
        }
        $request->session()->forget(self::PENDING);

        return $this->enter($request, $user->refresh());
    }

    private function enter(Request $request, User $user): AccountResource
    {
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return new AccountResource($user);
    }

    public function logout(Request $request): Response
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
