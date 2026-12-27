<?php

namespace App\Services;

use RuntimeException;

/**
 * Prépare une notification « Web Push » : chiffrement du contenu (RFC 8291) et signature du serveur (VAPID, RFC 8292).
 * Le service du navigateur (Google, Apple, Mozilla…) transporte le message sans pouvoir le lire.
 */
class WebPush
{
    /** En-têtes ASN.1 d'une clé publique P-256, à placer devant ses 65 octets. */
    private const PUBLIC_PREFIX = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

    public function __construct(private string $publicKey, private string $privateKey, private string $contact) {}

    /**
     * Service prêt à l'emploi, ou null si les clés sont absentes ou inutilisables.
     * La clé publique est recalculée à partir de la privée : les deux vont donc toujours ensemble,
     * même si elles ont été inversées ou mal recopiées chez l'hébergeur.
     */
    public static function fromConfig(): ?self
    {
        $config = config('services.webpush');
        foreach ([$config['private_key'], $config['public_key']] as $value) {
            $key = trim((string) $value, " \t\n\r\"'");
            if (strlen(self::decode($key)) === 32 && $public = self::publicFrom(self::decode($key))) {
                return new self($public, $key, $config['contact']);
            }
        }

        return null;
    }

    public function publicKey(): string
    {
        return $this->publicKey;
    }

    private static function publicFrom(string $private): ?string
    {
        $key = openssl_pkey_get_private(self::pem('EC PRIVATE KEY', hex2bin('30310201010420').$private.hex2bin('a00a06082a8648ce3d030107')));
        $point = $key ? openssl_pkey_get_details($key)['ec'] : null;

        return $point ? self::encode("\x04".str_pad($point['x'], 32, "\0", STR_PAD_LEFT).str_pad($point['y'], 32, "\0", STR_PAD_LEFT)) : null;
    }

    /** @return array{headers: array<string, string>, body: string} */
    public function prepare(string $endpoint, string $userKey, string $userToken, string $payload): array
    {
        return [
            'headers' => [
                'Authorization' => 'vapid t='.$this->token($endpoint).', k='.$this->publicKey,
                'Content-Encoding' => 'aes128gcm',
                'Content-Type' => 'application/octet-stream',
                'TTL' => '86400',
                'Urgency' => 'high',
            ],
            'body' => $this->encrypt($payload, self::decode($userKey), self::decode($userToken)),
        ];
    }

    /** Les deux derniers paramètres ne servent qu'à vérifier le calcul avec l'exemple officiel de la RFC. */
    public function encrypt(string $payload, string $userKey, string $userToken, ?string $localPrivatePem = null, ?string $salt = null): string
    {
        $local = $localPrivatePem
            ? openssl_pkey_get_private($localPrivatePem)
            : openssl_pkey_new([
                'config' => resource_path('openssl.cnf'),
                'curve_name' => 'prime256v1',
                'private_key_type' => OPENSSL_KEYTYPE_EC,
            ]);
        $remote = openssl_pkey_get_public(self::publicPem($userKey));
        if (! $local || ! $remote) {
            throw new RuntimeException('Clé de notification invalide : '.openssl_error_string());
        }

        $point = openssl_pkey_get_details($local)['ec'];
        $localPublic = "\x04".str_pad($point['x'], 32, "\0", STR_PAD_LEFT).str_pad($point['y'], 32, "\0", STR_PAD_LEFT);
        $secret = openssl_pkey_derive($remote, $local, 32);
        if ($secret === false) {
            throw new RuntimeException('Le secret partagé n\'a pas pu être calculé.');
        }

        $salt ??= random_bytes(16);
        $key = hash_hkdf('sha256', str_pad($secret, 32, "\0", STR_PAD_LEFT), 32, "WebPush: info\0".$userKey.$localPublic, $userToken);
        $contentKey = hash_hkdf('sha256', $key, 16, "Content-Encoding: aes128gcm\0", $salt);
        $nonce = hash_hkdf('sha256', $key, 12, "Content-Encoding: nonce\0", $salt);
        $encrypted = openssl_encrypt($payload."\x02", 'aes-128-gcm', $contentKey, OPENSSL_RAW_DATA, $nonce, $tag);

        return $salt.pack('N', 4096).chr(65).$localPublic.$encrypted.$tag;
    }

    /** Jeton signé qui prouve que la notification vient bien de ce serveur. */
    private function token(string $endpoint): string
    {
        $url = parse_url($endpoint);
        $content = self::encode(json_encode(['typ' => 'JWT', 'alg' => 'ES256'])).'.'.self::encode(json_encode([
            'aud' => "{$url['scheme']}://{$url['host']}",
            'exp' => time() + 12 * 3600,
            'sub' => $this->contact,
        ], JSON_UNESCAPED_SLASHES));

        $key = self::privatePem(self::decode($this->privateKey), self::decode($this->publicKey));
        if (! openssl_sign($content, $signature, $key, OPENSSL_ALGO_SHA256)) {
            throw new RuntimeException('Les clés VAPID sont invalides.');
        }

        return $content.'.'.self::encode(self::rawSignature($signature));
    }

    /** OpenSSL renvoie une signature ASN.1 ; le jeton attend les deux nombres de 32 octets à la suite. */
    private static function rawSignature(string $der): string
    {
        $raw = '';
        $offset = 2;
        for ($part = 0; $part < 2; $part++) {
            $length = ord($der[$offset + 1]);
            $raw .= str_pad(ltrim(substr($der, $offset + 2, $length), "\0"), 32, "\0", STR_PAD_LEFT);
            $offset += 2 + $length;
        }

        return $raw;
    }

    private static function publicPem(string $key): string
    {
        return self::pem('PUBLIC KEY', hex2bin(self::PUBLIC_PREFIX).$key);
    }

    public static function privatePem(string $private, string $public): string
    {
        return self::pem('EC PRIVATE KEY', hex2bin('30770201010420').$private.hex2bin('a00a06082a8648ce3d030107a144034200').$public);
    }

    private static function pem(string $type, string $der): string
    {
        return "-----BEGIN $type-----\n".chunk_split(base64_encode($der), 64, "\n")."-----END $type-----\n";
    }

    public static function encode(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    public static function decode(string $value): string
    {
        return base64_decode(strtr($value, '-_', '+/'));
    }
}
