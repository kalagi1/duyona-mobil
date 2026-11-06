<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PaytrSetting;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\URL;

class PaytrSettingsController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu işlem için yetkiniz yok.');
        }
    }

    public function show(Request $request)
    {
        $this->authorizeAdmin($request);

        $settings = PaytrSetting::query()->latest('id')->first();

        return response()->json($this->formatSettingsResponse($settings));
    }

    public function update(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'enabled' => 'required|boolean',
            'merchant_id' => 'nullable|string|max:255',
            'merchant_key' => 'nullable|string|max:255',
            'merchant_salt' => 'nullable|string|max:255',
            'test_mode' => 'required|boolean',
            'debug_on' => 'required|boolean',
            'no_installment' => 'required|boolean',
            'max_installment' => 'required|integer|min:0|max:12',
            'currency' => 'required|string|max:10',
            'timeout_limit' => 'required|integer|min:1|max:60',
            'client_ip' => 'nullable|string|max:64',
        ]);

        $settings = PaytrSetting::query()->latest('id')->first();
        if ($settings) {
            $settings->update($data);
            PaytrSetting::query()->whereKeyNot($settings->id)->delete();
        } else {
            $settings = PaytrSetting::query()->create($data);
        }

        return response()->json($this->formatSettingsResponse($settings));
    }

    private function formatSettingsResponse(?PaytrSetting $settings): array
    {
        return [
            'enabled' => (bool) ($settings?->enabled ?? false),
            'merchant_id' => $settings?->merchant_id,
            'merchant_key' => $settings?->merchant_key,
            'merchant_salt' => $settings?->merchant_salt,
            'test_mode' => (bool) ($settings?->test_mode ?? true),
            'debug_on' => (bool) ($settings?->debug_on ?? true),
            'no_installment' => (bool) ($settings?->no_installment ?? true),
            'max_installment' => (int) ($settings?->max_installment ?? 0),
            'currency' => $settings?->currency ?: 'TL',
            'timeout_limit' => (int) ($settings?->timeout_limit ?? 30),
            'client_ip' => $settings?->client_ip,
            'callback_url' => URL::to('/api/paytr/callback'),
        ];
    }
}
