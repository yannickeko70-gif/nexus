<?php

namespace App\Http\Controllers;

use App\Http\Resources\AccountResource;
use App\Mail\ResetCodeMail;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Throwable;

/** Mot de passe oublié, en trois temps : recevoir un code, le vérifier, choisir un nouveau mot de passe. */
class PasswordController extends Controller
{
    private const MINUTES = 10;

    private const MAX_ATTEMPTS = 5;

    public function sendCode(Request $request): Response
    {
        $email = $this->email($request);
        $user = User::where('email', $email)->where('kind', User::MEMBER)->first();

        // Même réponse si l'adresse est inconnue : on ne révèle pas qui a un compte.
        if (! $user) {
            return response()->noContent();
        }

        $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        DB::table('password_codes')->upsert([
            'email' => $email,
            'code_hash' => Hash::make($code),
            'token_hash' => null,
            'attempts' => 0,
            'expires_at' => now()->addMinutes(self::MINUTES),
            'created_at' => now(),
            'updated_at' => now(),
        ], 'email');

        try {
            Mail::to($user)->send(new ResetCodeMail($user->name, $code, self::MINUTES));
        } catch (Throwable $error) {
            report($error);
            DB::table('password_codes')->where('email', $email)->delete();
            abort(503, "L'e-mail n'a pas pu être envoyé.");
        }

        return response()->noContent();
    }

    /** Un code juste est échangé contre un jeton, demandé à l'étape suivante. */
    public function verify(Request $request): JsonResponse
    {
        $email = $this->email($request);
        $code = $request->validate(['code' => ['required', 'digits:6']])['code'];

        // L'essai est compté avant la vérification : des requêtes simultanées ne donnent pas d'essais en plus.
        $counted = DB::table('password_codes')
            ->where('email', $email)
            ->whereNull('token_hash')
            ->where('attempts', '<', self::MAX_ATTEMPTS)
            ->where('expires_at', '>', now())
            ->increment('attempts');
        $row = DB::table('password_codes')->where('email', $email)->first();

        if (! $counted || ! $row || ! Hash::check($code, $row->code_hash)) {
            throw ValidationException::withMessages(['code' => 'Ce code est faux ou expiré. Vérifie-le, ou demandes-en un nouveau.']);
        }

        $token = Str::random(64);
        DB::table('password_codes')->where('email', $email)->update([
            'token_hash' => hash('sha256', $token),
            'expires_at' => now()->addMinutes(self::MINUTES),
        ]);

        return response()->json(['token' => $token]);
    }

    public function reset(Request $request): AccountResource
    {
        $email = $this->email($request);
        $data = $request->validate([
            'token' => ['required', 'string', 'size:64'],
            'password' => ['required', 'string', 'max:72', Password::min(8)],
        ]);

        $used = DB::table('password_codes')
            ->where('email', $email)
            ->where('token_hash', hash('sha256', $data['token']))
            ->where('expires_at', '>', now())
            ->delete();
        $user = $used ? User::where('email', $email)->where('kind', User::MEMBER)->first() : null;

        if (! $user) {
            throw ValidationException::withMessages(['token' => 'Cette demande a expiré. Recommence avec un nouveau code.']);
        }

        // Tous les appareils déjà connectés sont déconnectés.
        $user->forceFill(['password' => $data['password'], 'remember_token' => Str::random(60)])->save();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        $user->pushSubscriptions()->delete();

        Auth::guard('web')->login($user, remember: true);
        $request->session()->regenerate();

        return new AccountResource($user);
    }

    private function email(Request $request): string
    {
        return mb_strtolower($request->validate(['email' => ['required', 'string', 'email', 'max:255']])['email']);
    }
}
