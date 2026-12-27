<?php

namespace App\Support;

/**
 * Ouvre une adresse choisie par un utilisateur, sans jamais laisser le serveur contacter une machine interne.
 *
 * L'adresse IP est vérifiée puis imposée à la connexion : le nom ne peut pas désigner une autre machine entre les deux.
 * Chaque redirection repasse par les mêmes contrôles.
 */
class SafeHttp
{
    private const MAX_REDIRECTS = 3;

    private const TIMEOUT = 5;

    /** @return array{url: string, type: string, body: string, complete: bool}|null */
    public function get(string $url, int $maxBytes): ?array
    {
        $deadline = microtime(true) + self::TIMEOUT;

        for ($step = 0; $step <= self::MAX_REDIRECTS; $step++) {
            $target = $this->target($url);
            $left = (int) (($deadline - microtime(true)) * 1000);
            if (! $target || $left <= 0) {
                return null;
            }

            $response = $this->fetch($url, $target, $maxBytes, $left);
            if (! $response) {
                return null;
            }
            if ($response['redirect']) {
                $url = $response['redirect'];

                continue;
            }

            return $response['status'] === 200
                ? ['url' => $url, 'type' => $response['type'], 'body' => $response['body'], 'complete' => $response['complete']]
                : null;
        }

        return null;
    }

    /** Une vraie adresse web publique, ou null. */
    private function target(string $url): ?array
    {
        $parts = parse_url($url);
        $scheme = strtolower($parts['scheme'] ?? '');
        $host = strtolower($parts['host'] ?? '');
        $port = $parts['port'] ?? ($scheme === 'https' ? 443 : 80);

        if (! in_array($scheme, ['http', 'https'], true) || isset($parts['user']) || ! $this->allowsPort($port)
            // Un nom de domaine, jamais une adresse IP, quelle que soit son écriture.
            || ! preg_match('/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/', $host)) {
            return null;
        }

        $ips = $this->resolve($host);
        foreach ($ips as $ip) {
            if (! $this->isPublic($ip)) {
                return null;
            }
        }

        return $ips ? ['host' => $host, 'port' => $port, 'ip' => $ips[0]] : null;
    }

    protected function allowsPort(int $port): bool
    {
        return in_array($port, [80, 443], true);
    }

    /** @return array<int, string> */
    protected function resolve(string $host): array
    {
        return gethostbynamel($host) ?: [];
    }

    protected function isPublic(string $ip): bool
    {
        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_IPV4 | FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false
            // Plages internes que PHP laisse passer : opérateurs (100.64/10), tests (198.18/15) et multidiffusion.
            && ! preg_match('/^(100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])|198\.1[89]|192\.0\.[02]|198\.51\.100|203\.0\.113|22[4-9]|23\d)\./', $ip);
    }

    private function fetch(string $url, array $target, int $maxBytes, int $milliseconds): ?array
    {
        $body = '';
        $complete = true;
        $curl = curl_init($url);
        curl_setopt_array($curl, [
            CURLOPT_RESOLVE => ["{$target['host']}:{$target['port']}:{$target['ip']}"],
            CURLOPT_PROTOCOLS_STR => 'http,https',
            CURLOPT_IPRESOLVE => CURL_IPRESOLVE_V4,
            CURLOPT_PROXY => '',
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT_MS => $milliseconds,
            CURLOPT_ENCODING => '',
            CURLOPT_USERAGENT => 'Mozilla/5.0 (compatible; NexusBot/1.0; link preview)',
            CURLOPT_HTTPHEADER => ['Accept-Language: fr,en;q=0.8'],
            CURLOPT_WRITEFUNCTION => function ($curl, string $chunk) use (&$body, &$complete, $maxBytes) {
                $body .= $chunk;
                if (strlen($body) <= $maxBytes) {
                    return strlen($chunk);
                }
                $body = substr($body, 0, $maxBytes);
                $complete = false;

                return 0;
            },
        ]);
        $done = curl_exec($curl);
        // Arrêt volontaire à la taille maximale : ce qui est déjà reçu suffit.
        if (! $done && $complete) {
            return null;
        }

        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);

        return [
            'status' => $status,
            'type' => strtolower((string) curl_getinfo($curl, CURLINFO_CONTENT_TYPE)),
            'redirect' => $status >= 300 && $status < 400 ? (curl_getinfo($curl, CURLINFO_REDIRECT_URL) ?: null) : null,
            'body' => $body,
            'complete' => $complete,
        ];
    }
}
