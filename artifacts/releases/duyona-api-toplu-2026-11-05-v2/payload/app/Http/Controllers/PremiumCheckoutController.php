<?php

namespace App\Http\Controllers;

use App\Models\PaytrSetting;
use App\Models\PremiumPayment;
use App\Services\PaytrService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PremiumCheckoutController extends Controller
{
    public function __construct(private readonly PaytrService $paytrService)
    {
    }

    public function checkout(string $token)
    {
        $payment = PremiumPayment::query()->where('checkout_token', $token)->firstOrFail();
        abort_if(!$payment->iframe_token, 404);

        $iframeUrl = 'https://www.paytr.com/odeme/guvenli/' . $payment->iframe_token;

        return response($this->htmlPage($iframeUrl), 200)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    public function success(string $token)
    {
        $payment = PremiumPayment::query()->where('checkout_token', $token)->firstOrFail();
        return response($this->resultHtml('success', $payment->id), 200)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    public function fail(string $token)
    {
        $payment = PremiumPayment::query()->where('checkout_token', $token)->firstOrFail();
        return response($this->resultHtml('failed', $payment->id), 200)->header('Content-Type', 'text/html; charset=UTF-8');
    }

    public function callback(Request $request)
    {
        $payment = PremiumPayment::query()->where('merchant_oid', (string) $request->input('merchant_oid'))->first();
        if (!$payment) {
            return response('PAYMENT_NOT_FOUND', 404);
        }

        $settings = PaytrSetting::query()->first();
        if (!$settings) {
            return response('SETTINGS_NOT_FOUND', 422);
        }

        $hash = (string) $request->input('hash');
        $status = (string) $request->input('status');
        $totalAmount = (string) $request->input('total_amount');

        if (!$this->paytrService->verifyCallbackHash($settings, $payment->merchant_oid, $status, $totalAmount, $hash)) {
            return response('BAD_HASH', 403);
        }

        DB::transaction(function () use ($payment, $status, $request) {
            if ($status === 'success') {
                $days = $payment->plan_code === 'premium_yearly' ? 365 : 30;
                $base = $payment->user->premium_until && $payment->user->premium_until->isFuture()
                    ? $payment->user->premium_until
                    : now();
                $expiresAt = $base->copy()->addDays($days);

                $payment->update([
                    'status' => 'paid',
                    'paytr_payment_type' => $request->input('payment_type'),
                    'paid_at' => now(),
                    'expires_at' => $expiresAt,
                    'meta' => array_merge($payment->meta ?? [], [
                        'payment_type' => $request->input('payment_type'),
                        'payment_amount' => $request->input('payment_amount'),
                        'total_amount' => $request->input('total_amount'),
                    ]),
                ]);

                $payment->user->update([
                    'is_premium' => true,
                    'premium_until' => $expiresAt,
                ]);
            } else {
                $payment->update([
                    'status' => 'failed',
                    'paytr_error' => $request->input('failed_reason_msg') ?: $request->input('failed_reason_code'),
                    'meta' => array_merge($payment->meta ?? [], [
                        'failed_reason_code' => $request->input('failed_reason_code'),
                        'failed_reason_msg' => $request->input('failed_reason_msg'),
                    ]),
                ]);
            }
        });

        return response('OK', 200);
    }

    private function htmlPage(string $iframeUrl): string
    {
        return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><title>Duyona Premium Odeme</title><style>html,body{margin:0;padding:0;min-height:100%;height:100%;background:#fff;overflow:auto;-webkit-overflow-scrolling:touch}iframe{border:0;width:100%;min-height:100vh;height:100vh;display:block}</style></head><body><iframe src="' . e($iframeUrl) . '" name="paytriframe" scrolling="yes"></iframe></body></html>';
    }

    private function resultHtml(string $status, int $paymentId): string
    {
        $schemeUrl = 'duyonaexpo2://premium-payment?status=' . $status . '&payment_id=' . $paymentId;
        $title = $status === 'success' ? 'Odeme Tamamlandi' : 'Odeme Basarisiz';
        $body = $status === 'success' ? 'Uygulamaya donuluyor...' : 'Odeme sonucu uygulamaya iletiliyor...';

        return '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' . $title . '</title><script>setTimeout(function(){window.location.href=' . json_encode($schemeUrl) . ';},400);</script><style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;background:#f8fafc;color:#0f172a}div{text-align:center;padding:24px}strong{display:block;font-size:22px;margin-bottom:10px}</style></head><body><div><strong>' . $title . '</strong><span>' . $body . '</span></div></body></html>';
    }
}
