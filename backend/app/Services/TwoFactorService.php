<?php

namespace App\Services;

use App\Models\User;
use App\Support\Totp;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class TwoFactorService
{
    private const RECOVERY_CODES = 8;

    /** @return array{secret: string, uri: string} */
    public function prepare(User $user): array
    {
        $secret = Totp::secret();
        $user->forceFill(['two_factor_secret' => $secret, 'two_factor_last_step' => null])->save();

        return ['secret' => $secret, 'uri' => Totp::uri($secret, $user->email)];
    }

    /** Accepte un code de l'application, ou l'un des codes de secours (à usage unique). */
    public function check(User $user, string $code): bool
    {
        $code = Str::lower(preg_replace('/[\s-]/', '', $code));

        // Verrou : le même code envoyé deux fois en même temps ne passe qu'une fois.
        return DB::transaction(function () use ($user, $code) {
            $locked = User::whereKey($user->id)->lockForUpdate()->firstOrFail();

            return preg_match('/^\d{6}$/', $code) ? $this->checkApp($locked, $code) : $this->checkRecovery($locked, $code);
        });
    }

    /** @return array<int, string> Affichés une seule fois : on n'en garde que l'empreinte. */
    public function renewRecoveryCodes(User $user): array
    {
        $codes = array_map(fn () => Str::lower(Str::random(5).'-'.Str::random(5)), range(1, self::RECOVERY_CODES));
        $user->forceFill(['two_factor_recovery' => array_map(fn (string $code) => $this->hash(str_replace('-', '', $code)), $codes)])->save();

        return $codes;
    }

    public function disable(User $user): void
    {
        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_confirmed_at' => null,
            'two_factor_recovery' => null,
            'two_factor_last_step' => null,
        ])->save();
    }

    private function checkApp(User $user, string $code): bool
    {
        try {
            $secret = $user->two_factor_secret;
        } catch (DecryptException $error) {
            // APP_KEY a changé : le secret est illisible, seuls les codes de secours marchent encore.
            report($error);

            return false;
        }

        $step = $secret ? Totp::match($secret, $code, $user->two_factor_last_step) : null;
        if ($step === null) {
            return false;
        }

        return $user->forceFill(['two_factor_last_step' => $step])->save();
    }

    private function checkRecovery(User $user, string $code): bool
    {
        $hashes = $user->two_factor_recovery ?? [];
        $left = array_values(array_diff($hashes, [$this->hash($code)]));
        if (count($left) === count($hashes)) {
            return false;
        }

        return $user->forceFill(['two_factor_recovery' => $left])->save();
    }

    private function hash(string $code): string
    {
        return hash('sha256', $code);
    }
}
