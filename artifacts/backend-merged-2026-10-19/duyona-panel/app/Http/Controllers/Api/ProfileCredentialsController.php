<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserAward;
use App\Models\UserMembership;
use Illuminate\Http\Request;

/**
 * Psikoloğun profilinde gösterilen "Üyelikler" ve "Onurlar ve Ödüller".
 * Belge/onay gerektirmez; psikolog kendisi ekler, düzenler, siler. Yalnızca psikologlar kullanabilir.
 */
class ProfileCredentialsController extends Controller
{
    private function psychologist(Request $request)
    {
        $user = $request->user();
        if (!$user || $user->role !== 'psychologist') {
            abort(403, 'Bu işlem yalnızca psikologlar içindir.');
        }

        return $user;
    }

    private function ensureOwner(Request $request, $model): void
    {
        if ((int) $model->user_id !== (int) $request->user()->id) {
            abort(403, 'Bu kayıt size ait değil.');
        }
    }

    // ───────────── Üyelikler ─────────────

    private function membershipRules(): array
    {
        return [
            'organization' => 'required|string|max:255',
            'role' => 'nullable|string|max:255',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'is_current' => 'nullable|boolean',
        ];
    }

    private function membershipData(array $data): array
    {
        // "Devam ediyor" işaretliyse bitiş tarihi olmaz
        if (!empty($data['is_current'])) {
            $data['end_date'] = null;
        }
        $data['is_current'] = (bool) ($data['is_current'] ?? false);
        $data['organization'] = trim($data['organization']);

        return $data;
    }

    public function membershipsIndex(Request $request)
    {
        $user = $this->psychologist($request);

        return response()->json(
            UserMembership::where('user_id', $user->id)->ordered()->get()->map->toApi()->values()
        );
    }

    public function membershipsStore(Request $request)
    {
        $user = $this->psychologist($request);
        $data = $this->membershipData($request->validate($this->membershipRules()));

        $item = UserMembership::create($data + ['user_id' => $user->id]);

        return response()->json($item->toApi(), 201);
    }

    public function membershipsUpdate(Request $request, UserMembership $membership)
    {
        $this->psychologist($request);
        $this->ensureOwner($request, $membership);
        $data = $this->membershipData($request->validate($this->membershipRules()));

        $membership->update($data);

        return response()->json($membership->fresh()->toApi());
    }

    public function membershipsDestroy(Request $request, UserMembership $membership)
    {
        $this->psychologist($request);
        $this->ensureOwner($request, $membership);
        $membership->delete();

        return response()->json(['message' => 'Üyelik silindi.']);
    }

    // ───────────── Onurlar ve Ödüller ─────────────

    private function awardRules(): array
    {
        return [
            'title' => 'required|string|max:255',
            'issuer' => 'nullable|string|max:255',
            'awarded_at' => 'nullable|date',
            'description' => 'nullable|string|max:1000',
        ];
    }

    public function awardsIndex(Request $request)
    {
        $user = $this->psychologist($request);

        return response()->json(
            UserAward::where('user_id', $user->id)->ordered()->get()->map->toApi()->values()
        );
    }

    public function awardsStore(Request $request)
    {
        $user = $this->psychologist($request);
        $data = $request->validate($this->awardRules());
        $data['title'] = trim($data['title']);

        $item = UserAward::create($data + ['user_id' => $user->id]);

        return response()->json($item->toApi(), 201);
    }

    public function awardsUpdate(Request $request, UserAward $award)
    {
        $this->psychologist($request);
        $this->ensureOwner($request, $award);
        $data = $request->validate($this->awardRules());
        $data['title'] = trim($data['title']);

        $award->update($data);

        return response()->json($award->fresh()->toApi());
    }

    public function awardsDestroy(Request $request, UserAward $award)
    {
        $this->psychologist($request);
        $this->ensureOwner($request, $award);
        $award->delete();

        return response()->json(['message' => 'Ödül silindi.']);
    }
}
