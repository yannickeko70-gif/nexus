<?php

namespace App\Support;

/** Décrit un appareil à partir de ce que son navigateur annonce. */
class Device
{
    private const BROWSERS = ['Edg' => 'Edge', 'OPR/' => 'Opera', 'SamsungBrowser' => 'Samsung Internet', 'Firefox' => 'Firefox', 'FxiOS' => 'Firefox', 'Chrome' => 'Chrome', 'CriOS' => 'Chrome', 'Safari' => 'Safari'];

    private const SYSTEMS = ['iPhone' => 'iPhone', 'iPad' => 'iPad', 'Android' => 'Android', 'Windows' => 'Windows', 'CrOS' => 'ChromeOS', 'Macintosh' => 'Mac', 'Linux' => 'Linux'];

    /** L'identifiant d'une session donne accès au compte : on n'en montre que l'empreinte. */
    public static function id(string $sessionId): string
    {
        return hash('sha256', $sessionId);
    }

    /** @return array{browser: ?string, system: ?string, mobile: bool} */
    public static function describe(?string $agent): array
    {
        $agent = (string) $agent;
        $find = function (array $names) use ($agent): ?string {
            foreach ($names as $needle => $name) {
                if (str_contains($agent, $needle)) {
                    return $name;
                }
            }

            return null;
        };
        $system = $find(self::SYSTEMS);

        return [
            // Ouverte depuis l'écran d'accueil d'un iPhone, l'appli ne se présente pas comme Safari.
            'browser' => $find(self::BROWSERS) ?? (in_array($system, ['iPhone', 'iPad'], true) ? 'Appli Nexus' : null),
            'system' => $system,
            'mobile' => in_array($system, ['iPhone', 'iPad', 'Android'], true),
        ];
    }
}
