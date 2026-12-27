<?php

namespace App\Support;

/** Codes à 6 chiffres des applications d'authentification (RFC 6238). */
class Totp
{
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

    private const PERIOD = 30;

    public static function secret(): string
    {
        return implode('', array_map(fn () => self::ALPHABET[random_int(0, 31)], range(1, 32)));
    }

    public static function uri(string $secret, string $account): string
    {
        return 'otpauth://totp/'.rawurlencode("Nexus:$account").'?'.http_build_query(['secret' => $secret, 'issuer' => 'Nexus']);
    }

    /**
     * Période du code s'il est juste, sinon null. Une période de décalage est acceptée, pour les horloges imprécises.
     * Un code déjà utilisé ($after) est refusé.
     */
    public static function match(string $secret, string $code, ?int $after = null): ?int
    {
        $now = intdiv(now()->getTimestamp(), self::PERIOD);

        foreach ([$now, $now - 1, $now + 1] as $step) {
            if ($step > ($after ?? 0) && hash_equals(self::code($secret, $step), $code)) {
                return $step;
            }
        }

        return null;
    }

    public static function code(string $secret, ?int $step = null): string
    {
        $step ??= intdiv(now()->getTimestamp(), self::PERIOD);
        $hash = hash_hmac('sha1', pack('J', $step), self::decode($secret), true);
        $value = unpack('N', substr($hash, ord($hash[19]) & 0x0F, 4))[1] & 0x7FFFFFFF;

        return str_pad((string) ($value % 1_000_000), 6, '0', STR_PAD_LEFT);
    }

    private static function decode(string $secret): string
    {
        $bits = implode('', array_map(fn (string $char) => sprintf('%05b', strpos(self::ALPHABET, $char)), str_split($secret)));

        return implode('', array_map(fn (string $byte) => chr(bindec($byte)), str_split(substr($bits, 0, intdiv(strlen($bits), 8) * 8), 8)));
    }
}
