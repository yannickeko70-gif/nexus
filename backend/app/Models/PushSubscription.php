<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

/** Un appareil qui accepte de recevoir les notifications. */
#[Fillable(['user_id', 'endpoint', 'endpoint_hash', 'public_key', 'auth_token', 'device', 'locale'])]
class PushSubscription extends Model
{
    /**
     * Seuls services acceptés (Chrome, Firefox, Edge, Safari). Le serveur appelle cette adresse :
     * sans cette liste, quelqu'un pourrait lui faire contacter n'importe quelle machine.
     */
    private const HOSTS = ['fcm.googleapis.com', '*.push.services.mozilla.com', '*.notify.windows.com', '*.push.apple.com'];

    public static function accepts(string $endpoint): bool
    {
        $url = parse_url($endpoint);

        return ($url['scheme'] ?? null) === 'https'
            && ! isset($url['port'], $url['user'])
            && str($url['host'] ?? '')->is(self::HOSTS);
    }
}
