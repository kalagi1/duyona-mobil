<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\MarketplacePayout;
use App\Models\UserNotification;
use App\Services\PaytrService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class MarketplacePayoutController extends Controller
{
    public function __construct(
        private readonly PaytrService $paytrService,
    ) {
    }

    public function callback(Request $request)
    {
        $post = $request->all();
        $transIdsRaw = str_replace('\\', '', (string) ($post['trans_ids'] ?? ''));
        $hash = (string) ($post['hash'] ?? '');

        if ($transIdsRaw === '' || $hash === '') {
            return response('PAYTR notification failed: invalid payload', 400)->header('Content-Type', 'text/plain');
        }

        $settings = $this->paytrService->settings();
        if (!$settings || !$this->paytrService->isConfigured()) {
            return response('PAYTR notification failed: settings missing', 400)->header('Content-Type', 'text/plain');
        }

        $expectedHash = base64_encode(hash_hmac(
            'sha256',
            $transIdsRaw . trim((string) $settings->merchant_salt),
            trim((string) $settings->merchant_key),
            true
        ));

        if (!hash_equals($expectedHash, $hash)) {
            return response('PAYTR notification failed: bad hash', 400)->header('Content-Type', 'text/plain');
        }

        $transIds = json_decode($transIdsRaw, true);
        if (!is_array($transIds)) {
            return response('PAYTR notification failed: invalid trans_ids', 400)->header('Content-Type', 'text/plain');
        }

        foreach ($transIds as $transId) {
            $transId = trim((string) $transId);
            if ($transId === '') {
                continue;
            }

            DB::transaction(function () use ($transId, $post, $transIds) {
                $payout = MarketplacePayout::query()
                    ->with(['appointment', 'psychologist'])
                    ->where('trans_id', $transId)
                    ->lockForUpdate()
                    ->first();

                if (!$payout || $payout->status === 'transferred') {
                    return;
                }

                $payout->update([
                    'status' => 'transferred',
                    'transferred_at' => now(),
                    'paytr_response' => array_merge($payout->paytr_response ?? [], [
                        'callback' => [
                            'trans_ids' => $transIds,
                            'raw' => $post,
                        ],
                    ]),
                    'failure_reason' => null,
                ]);

                if ($payout->psychologist_id) {
                    UserNotification::query()->create([
                        'user_id' => $payout->psychologist_id,
                        'title' => 'Kazanç aktarımı tamamlandı',
                        'body' => number_format((float) $payout->net_amount, 2, ',', '.') . ' TL IBAN hesabınıza aktarıldı.',
                        'data' => [
                            'type' => 'marketplace_payout_completed',
                            'appointment_id' => $payout->appointment_id,
                            'payout_id' => $payout->id,
                            'amount' => (float) $payout->net_amount,
                            'reference' => $payout->paytr_reference,
                        ],
                        'is_read' => false,
                    ]);
                }
            });
        }

        return response('OK', 200)->header('Content-Type', 'text/plain');
    }
}
