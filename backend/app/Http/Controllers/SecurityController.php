<?php

namespace App\Http\Controllers;

use App\Events\SessionsRevoked;
use App\Http\Resources\AccountResource;
use App\Models\User;
use App\Services\TwoFactorService;
use App\Support\Device;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Appareils connectés et double authentification. */
class SecurityController extends Controller
{
    public function __construct(private TwoFactorService $twoFactor) {}

    public function devices(Request $request): JsonResponse
    {
        $current = $request->session()->getId();

        return response()->json($this->sessions($request)->map(fn (object $session) => [
            'id' => Device::id($session->id),
            ...Device::describe($session->user_agent),
            'ip' => $session->ip_address,
            'last_active_at' => Carbon::createFromTimestamp($session->last_activity)->toISOString(),
            'current' => $session->id === $current,
        ])->sortByDesc('current')->values());
    }

    public function revoke(Request $request, string $device): Response
    {
        $session = $this->sessions($request)->first(fn (object $session) => Device::id($session->id) === $device);
        abort_unless($session, 404);
        abort_if($session->id === $request->session()->getId(), 422);
        $this->close($request, collect([$session]));

        return response()->noContent();
    }

    public function revokeOthers(Request $request): Response
    {
        $this->close($request, $this->sessions($request)->where('id', '!=', $request->session()->getId()), all: true);

        return response()->noContent();
    }

    public function prepare(Request $request): JsonResponse
    {
        $this->confirmPassword($request);
        abort_if($request->user()->hasTwoFactor(), 422);

        return response()->json($this->twoFactor->prepare($request->user()));
    }

    /** Un premier code juste prouve que l'application est bien réglée. */
    public function confirm(Request $request): JsonResponse
    {
        $user = $this->member($request);
        $code = $request->validate(['code' => ['required', 'string', 'regex:/^\d{3}\s?\d{3}$/']])['code'];
        abort_if($user->hasTwoFactor(), 422);
        if (! $this->twoFactor->check($user, $code)) {
            throw ValidationException::withMessages(['code' => __("Ce code n'est pas le bon. Attends le suivant dans ton application, puis réessaie.")]);
        }
        $user->refresh()->forceFill(['two_factor_confirmed_at' => now()])->save();

        return $this->withCodes($user);
    }

    public function renewCodes(Request $request): JsonResponse
    {
        $this->confirmPassword($request);
        abort_unless($request->user()->hasTwoFactor(), 422);

        return $this->withCodes($request->user());
    }

    public function disable(Request $request): AccountResource
    {
        $this->confirmPassword($request);
        $this->twoFactor->disable($request->user());

        return new AccountResource($request->user());
    }

    private function withCodes(User $user): JsonResponse
    {
        $codes = $this->twoFactor->renewRecoveryCodes($user);

        return response()->json(['recovery_codes' => $codes, 'account' => new AccountResource($user)]);
    }

    private function confirmPassword(Request $request): void
    {
        $this->member($request);
        $request->validate(['password' => ['required', 'string', 'current_password:web']]);
    }

    private function member(Request $request): User
    {
        abort_unless($request->user()->kind === User::MEMBER, 403);

        return $request->user();
    }

    private function sessions(Request $request): Collection
    {
        return DB::table('sessions')
            ->where('user_id', $request->user()->id)
            ->where('last_activity', '>=', now()->subMinutes((int) config('session.lifetime'))->getTimestamp())
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity']);
    }

    /** Ferme des sessions, et coupe les notifications des mêmes appareils. */
    private function close(Request $request, Collection $sessions, bool $all = false): void
    {
        $user = $request->user();
        // Les anciennes versions laissaient un cookie « se souvenir de moi », qui rouvrirait une session.
        $user->forceFill(['remember_token' => null])->save();
        DB::table('sessions')->where('user_id', $user->id)->whereIn('id', $sessions->pluck('id'))->delete();

        $devices = $user->pushSubscriptions();
        $all
            ? $devices->where(fn ($query) => $query->whereNull('device')->orWhere('device', '!=', Device::id($request->session()->getId())))->delete()
            : $devices->whereIn('device', $sessions->map(fn (object $session) => Device::id($session->id)))->delete();

        broadcast(new SessionsRevoked([$user->id], []));
    }
}
