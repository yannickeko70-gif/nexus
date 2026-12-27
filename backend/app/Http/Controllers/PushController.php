<?php

namespace App\Http\Controllers;

use App\Models\PushSubscription;
use App\Services\WebPush;
use App\Support\Device;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PushController extends Controller
{
    /** Enregistre l'appareil. Un appareil n'appartient qu'au dernier compte qui s'y est connecté. */
    public function store(Request $request): Response
    {
        $data = $request->validate([
            'endpoint' => ['required', 'string', 'max:1000', function (string $attribute, mixed $value, Closure $fail) {
                if (! PushSubscription::accepts((string) $value)) {
                    $fail(__('Ce service de notification n\'est pas accepté.'));
                }
            }],
            'keys.p256dh' => ['required', 'string', 'max:120', $this->bytes(65)],
            'keys.auth' => ['required', 'string', 'max:40', $this->bytes(16)],
        ]);

        PushSubscription::updateOrCreate(['endpoint_hash' => hash('sha256', $data['endpoint'])], [
            'user_id' => $request->user()->id,
            'endpoint' => $data['endpoint'],
            'public_key' => $data['keys']['p256dh'],
            'auth_token' => $data['keys']['auth'],
            'locale' => app()->getLocale(),
            'device' => $request->hasSession() ? Device::id($request->session()->getId()) : null,
        ]);

        return response()->noContent();
    }

    public function destroy(Request $request): Response
    {
        $data = $request->validate(['endpoint' => ['required', 'string']]);
        $request->user()->pushSubscriptions()->where('endpoint_hash', hash('sha256', $data['endpoint']))->delete();

        return response()->noContent();
    }

    private function bytes(int $length): Closure
    {
        return function (string $attribute, mixed $value, Closure $fail) use ($length) {
            if (strlen(WebPush::decode((string) $value)) !== $length) {
                $fail(__('Cette clé de notification est invalide.'));
            }
        };
    }
}
