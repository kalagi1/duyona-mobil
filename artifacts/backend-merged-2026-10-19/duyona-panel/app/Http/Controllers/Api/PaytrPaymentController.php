<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AllowedDepartment;
use App\Models\Appointment;
use App\Models\CalendarSlot;
use App\Models\Complaint;
use App\Models\ComplaintOffer;
use App\Models\PaytrPaymentSession;
use App\Models\Room;
use App\Models\User;
use App\Models\UserEducation;
use App\Models\UserNotification;
use App\Services\AgreementService;
use App\Services\ExpoPushService;
use App\Services\NetgsmSmsService;
use App\Services\PaytrService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use RuntimeException;

class PaytrPaymentController extends Controller
{
    private function platformProvider(Request $request): string
    {
        $raw = strtolower((string) ($request->header('X-Platform') ?: $request->input('platform') ?: $request->userAgent() ?: ''));

        if (str_contains($raw, 'android')) {
            return 'google_play';
        }

        return 'ios_store';
    }

    private function disabledPaymentMessage(Request $request, string $scope): string
    {
        $provider = $this->platformProvider($request);
        $platformMessage = $provider === 'google_play'
            ? 'Android için Google ödeme altyapısı entegre edilecek.'
            : 'iPhone için iOS ödeme altyapısı entegre edilecek.';

        return match ($scope) {
            'room_donation' => 'Bağış ödeme akışında PayTR devre dışı bırakıldı. ' . $platformMessage,
            'appointment' => 'Randevu ödeme akışında PayTR devre dışı bırakıldı. ' . $platformMessage,
            default => 'PayTR ödeme akışı devre dışı bırakıldı. ' . $platformMessage,
        };
    }

    private function disabledPaymentResponse(Request $request, string $scope, int $status = 410)
    {
        return response()->json([
            'status' => 'integration_pending',
            'provider' => $this->platformProvider($request),
            'message' => $this->disabledPaymentMessage($request, $scope),
        ], $status);
    }

    private function isWorkingDay(User $psychologist, string $date): bool
    {
        $availableWeekdays = collect($psychologist->available_weekdays ?? [1, 2, 3, 4, 5, 6, 7])
            ->map(fn ($day) => (int) $day)
            ->all();

        return in_array(Carbon::parse($date)->dayOfWeekIso, $availableWeekdays, true);
    }

    public function __construct(
        private readonly PaytrService $paytrService,
        private readonly NetgsmSmsService $netgsmSmsService,
        private readonly ExpoPushService $expoPushService,
        private readonly AgreementService $agreementService,
    ) {
    }

    public function initiate(Request $request)
    {
        $user = $request->user();
        $this->expirePendingSessions();

        $data = $request->validate([
            'psychologist_id' => 'required|integer|exists:users,id',
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
            'note' => 'nullable|string',
            'service_area' => 'nullable|string|max:255',
            'complaint_id' => 'nullable|integer|exists:complaints,id',
            'offer_id' => 'nullable|integer|exists:complaint_offers,id',
            'checkout_mode' => 'nullable|string|in:iframe,direct',
            'distance_sales_agreement_accepted' => 'required|accepted',
            'distance_sales_agreement_version' => 'required|string|max:40',
        ]);

        $psychologist = User::query()->findOrFail($data['psychologist_id']);
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadi.'], 404);
        }
        if (!(bool) $psychologist->is_psychologist_approved) {
            return response()->json(['message' => 'Psikolog henuz admin onayinda.'], 422);
        }

        if (!$this->paytrService->isConfigured()) {
            return response()->json(['message' => 'PayTR ayarlari yapilmamis veya pasif.'], 422);
        }

        if (!in_array((int) $data['hour'], $psychologist->workingHoursForDate($data['date']), true)) {
            return response()->json(['message' => 'Secilen saat calisma saatleri disinda.'], 422);
        }
        if (!$this->isWorkingDay($psychologist, $data['date'])) {
            return response()->json(['message' => 'Secilen gun calisma gunleri arasinda degil.'], 422);
        }

        $requestedDateTime = Carbon::parse($data['date'] . ' ' . sprintf('%02d:00:00', $data['hour']));
        if ($requestedDateTime->lt(Carbon::now())) {
            return response()->json(['message' => 'Gecmis bir saate randevu alinamaz.'], 422);
        }

        if (!$this->slotAvailable($psychologist->id, $data['date'], (int) $data['hour'])) {
            return response()->json(['message' => 'Bu saat su anda baska bir islemde veya dolu.'], 422);
        }

        try {
            $resolvedAmount = $this->resolveAppointmentAmountFromOfferContext(
                $request->user()->id,
                $psychologist->id,
                $data['complaint_id'] ?? null,
                $data['offer_id'] ?? null,
                $psychologist
            );
        } catch (RuntimeException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        $session = PaytrPaymentSession::query()->create([
            'session_uuid' => (string) Str::uuid(),
            'merchant_oid' => 'PAYTR' . strtoupper(Str::random(24)),
            'user_id' => $user->id,
            'psychologist_id' => $psychologist->id,
            'date' => $data['date'],
            'hour' => (int) $data['hour'],
            'service_area_title' => $data['service_area'] ?? null,
            'note' => $data['note'] ?? null,
            'amount' => $resolvedAmount,
            'currency' => 'TL',
            'status' => 'pending',
            'expires_at' => now()->addMinutes(30),
        ]);

        $agreement = $this->agreementService->renderDistanceSalesAgreement($user, $psychologist, $data);
        $this->agreementService->storeAcceptance(
            $user,
            $agreement,
            [
                'psychologist_id' => $psychologist->id,
                'date' => $data['date'],
                'hour' => (int) $data['hour'],
                'service_area' => $data['service_area'] ?? null,
                'accepted_version' => $data['distance_sales_agreement_version'],
            ],
            $request,
            'appointment_payment',
            (string) $session->session_uuid,
        );

        $checkoutMode = $data['checkout_mode'] ?? 'iframe';

        if ($checkoutMode === 'direct') {
            try {
                $payload = $this->paytrService->buildDirectCheckoutPayload($session, $user, $psychologist, $request);

                $session->update([
                    'checkout_url' => URL::to('/paytr/direct-checkout/' . $session->session_uuid),
                    'request_payload' => $payload,
                    'user_ip' => $payload['user_ip'] ?? null,
                    'currency' => $payload['currency'] ?? 'TL',
                ]);
            } catch (RuntimeException $exception) {
                $session->update([
                    'status' => 'failed',
                    'failed_reason_message' => $exception->getMessage(),
                ]);

                return response()->json([
                    'message' => $exception->getMessage(),
                ], 422);
            }

            return response()->json([
                'session_id' => $session->session_uuid,
                'checkout_url' => $session->checkout_url,
                'hosted_checkout_url' => $session->checkout_url,
                'checkout_mode' => 'direct',
                'amount' => (float) $session->amount,
                'currency' => $session->currency,
                'expires_at' => optional($session->expires_at)?->toISOString(),
            ]);
        }

        try {
            $checkout = $this->paytrService->createIframeCheckout($session, $user, $psychologist, $request);

            $session->update([
                'checkout_url' => $checkout['checkout_url'],
                'request_payload' => $checkout['request_payload'],
                'user_ip' => $checkout['user_ip'],
                'currency' => $checkout['request_payload']['currency'] ?? 'TL',
            ]);
        } catch (RuntimeException $exception) {
            $session->update([
                'status' => 'failed',
                'failed_reason_message' => $exception->getMessage(),
            ]);

            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        }

        return response()->json([
            'session_id' => $session->session_uuid,
            'checkout_url' => $session->checkout_url,
            'hosted_checkout_url' => $this->paytrService->buildHostedCheckoutUrl($session, 'Seans Odemesi'),
            'checkout_mode' => 'iframe',
            'amount' => (float) $session->amount,
            'currency' => $session->currency,
            'expires_at' => optional($session->expires_at)?->toISOString(),
        ]);
    }

    public function initiateRoomDonation(Request $request)
    {
        return $this->disabledPaymentResponse($request, 'room_donation');

        $user = $request->user();
        $this->expirePendingSessions();

        $data = $request->validate([
            'room_id' => 'required|string|exists:rooms,room_id',
            'amount' => 'required|numeric|min:1|max:100000',
        ]);

        $room = Room::query()
            ->with('user:id,name,role,email,phone')
            ->where('room_id', $data['room_id'])
            ->firstOrFail();

        if (!$room->allow_donation) {
            return response()->json(['message' => 'Bu odada bağış kapalı.'], 422);
        }

        if ((int) $room->user_id === (int) $user->id) {
            return response()->json(['message' => 'Kendi odanıza bağış yapamazsınız.'], 422);
        }

        if (!$this->paytrService->isConfigured()) {
            return response()->json(['message' => 'PayTR ayarlari yapilmamis veya pasif.'], 422);
        }

        $session = PaytrPaymentSession::query()->create([
            'session_uuid' => (string) Str::uuid(),
            'merchant_oid' => 'ROOMDON' . strtoupper(Str::random(22)),
            'user_id' => $user->id,
            'psychologist_id' => $room->user_id,
            'date' => now()->toDateString(),
            'hour' => (int) now()->format('H'),
            'service_area_title' => 'Oda Bagisi',
            'note' => $this->buildRoomDonationMeta($room),
            'amount' => round((float) $data['amount'], 2),
            'currency' => 'TL',
            'status' => 'pending',
            'payment_type' => 'room_donation',
            'expires_at' => now()->addMinutes(30),
        ]);

        try {
            $checkout = $this->paytrService->createIframeCheckout($session, $user, $room->user, $request);

            $session->update([
                'checkout_url' => $checkout['checkout_url'],
                'request_payload' => $checkout['request_payload'],
                'user_ip' => $checkout['user_ip'],
                'currency' => $checkout['request_payload']['currency'] ?? 'TL',
            ]);
        } catch (RuntimeException $exception) {
            $session->update([
                'status' => 'failed',
                'failed_reason_message' => $exception->getMessage(),
            ]);

            return response()->json([
                'message' => $exception->getMessage(),
            ], 422);
        }

        return response()->json([
            'session_id' => $session->session_uuid,
            'checkout_url' => $session->checkout_url,
            'hosted_checkout_url' => $this->paytrService->buildHostedCheckoutUrl($session, 'Oda Bagisi'),
            'amount' => (float) $session->amount,
            'currency' => $session->currency,
            'expires_at' => optional($session->expires_at)?->toISOString(),
        ]);
    }

    public function checkoutPage(PaytrPaymentSession $session)
    {
        abort_if(!$session->checkout_url, 404);

        $html = '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
            . '<title>Duyona Seans Odemesi</title>'
            . '<style>html,body{margin:0;padding:0;min-height:100%;height:100%;background:#fff;overflow:auto;-webkit-overflow-scrolling:touch}iframe{border:0;width:100%;min-height:100vh;height:100vh;display:block}</style>'
            . '</head><body><iframe src="'
            . e($session->checkout_url)
            . '" name="paytriframe" scrolling="yes" allow="payment *"></iframe></body></html>';

        return response($html)->header('Content-Type', 'text/html; charset=utf-8');
    }

    public function directCheckoutPage(PaytrPaymentSession $session)
    {
        abort_if($session->status !== 'pending', 410);
        abort_if(!$session->request_payload || !is_array($session->request_payload), 404);

        $payload = $session->request_payload;
        $debug = is_array($payload['__debug'] ?? null) ? $payload['__debug'] : [];
        unset($payload['__debug']);
        $summary = $session->service_area_title ?: 'Seans Ödemesi';
        $amount = number_format((float) $session->amount, 2, ',', '.');
        $postUrl = $this->paytrService->directPostUrl();

        $html = '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'
            . '<title>Duyona Seans Odemesi</title>'
            . '<style>'
            . 'html,body{margin:0;padding:0;background:#f7f1ee;color:#2f241f;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif}'
            . 'body{min-height:100vh}.wrap{max-width:560px;margin:0 auto;padding:20px 16px 32px}'
            . '.card{background:#fff;border-radius:26px;padding:20px;box-shadow:0 14px 40px rgba(57,33,26,.08);border:1px solid #f1dfd8}'
            . '.badge{display:inline-flex;padding:8px 12px;border-radius:999px;background:#f6e3db;color:#a34a38;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase}'
            . 'h1{font-size:28px;line-height:1.1;margin:14px 0 8px}.muted{color:#7d6b63;font-size:15px;line-height:1.5}'
            . '.grid{display:grid;gap:14px;margin-top:18px}.label{display:block;font-size:14px;font-weight:700;margin-bottom:8px;color:#47342d}'
            . '.input{width:100%;height:56px;border:1px solid #ead8d1;border-radius:18px;padding:0 16px;font-size:17px;box-sizing:border-box;background:#fff}'
            . '.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.price{margin:18px 0 0;padding:16px 18px;border-radius:20px;background:#fbf6f4;border:1px solid #f0dfd8;display:flex;justify-content:space-between;align-items:center}'
            . '.price strong{font-size:26px;color:#a34a38}.btn{width:100%;margin-top:18px;height:56px;border:0;border-radius:18px;background:#a34a38;color:#fff;font-size:18px;font-weight:800}'
            . '.foot{margin-top:12px;color:#8a746b;font-size:13px;line-height:1.45}.error{display:none;margin-top:12px;padding:12px 14px;border-radius:16px;background:#fff2f0;color:#b3402a;border:1px solid #f4c6bc;font-size:14px}.debug{margin-top:14px;padding:14px;border-radius:18px;background:#f9f4f2;border:1px dashed #e5cfc6;font-size:12px;color:#6d564f;white-space:pre-wrap;word-break:break-word}'
            . '</style></head><body><div class="wrap"><div class="card"><span class="badge">Duyona Guvenli Odeme</span><h1>Seans odemeni tamamla</h1><p class="muted">'
            . e($summary)
            . ' icin kart bilgilerini girerek odemeyi baslatabilirsin.</p><form action="'
            . e($postUrl)
            . '" method="post" id="paytr-direct-form" accept-charset="UTF-8" enctype="application/x-www-form-urlencoded"><div class="grid"><div><label class="label" for="cc_owner">Kart uzerindeki ad soyad</label><input class="input" id="cc_owner" name="cc_owner" type="text" placeholder="Ad Soyad" autocomplete="cc-name" required></div><div><label class="label" for="card_number">Kart numarasi</label><input class="input" id="card_number" name="card_number" type="tel" inputmode="numeric" placeholder="0000 0000 0000 0000" autocomplete="cc-number" required></div><div class="row"><div><label class="label" for="expiry_month">Son kullanma ayi</label><input class="input" id="expiry_month" name="expiry_month" type="tel" inputmode="numeric" maxlength="2" placeholder="AA" autocomplete="cc-exp-month" required></div><div><label class="label" for="expiry_year">Son kullanma yili</label><input class="input" id="expiry_year" name="expiry_year" type="tel" inputmode="numeric" maxlength="2" placeholder="YY" autocomplete="cc-exp-year" required></div></div><div><label class="label" for="cvv">CVV</label><input class="input" id="cvv" name="cvv" type="password" inputmode="numeric" maxlength="3" placeholder="000" autocomplete="cc-csc" required></div></div>'
            . $this->buildDirectHiddenFields($payload)
            . '<div class="price"><span>Toplam tutar</span><strong>₺'
            . e($amount)
            . '</strong></div><div class="error" id="form-error"></div><button class="btn" type="submit">Odemeyi Baslat</button><p class="foot">Kart bilgileri bu formdan dogrudan PayTR sistemine iletilir. Duyona sunucusuna kart bilgisi kaydedilmez.</p>'
            . (!empty($debug) ? '<details class="debug"><summary>Teknik kontrol</summary>' . e(json_encode($debug, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) . '</details>' : '')
            . '</form></div></div><script>'
            . 'var card=document.getElementById("card_number");var month=document.getElementById("expiry_month");var year=document.getElementById("expiry_year");var cvv=document.getElementById("cvv");'
            . 'if(card){card.addEventListener("input",function(){this.value=this.value.replace(/\\D/g,"").slice(0,16).replace(/(.{4})/g,"$1 ").trim();});}'
            . 'if(month){month.addEventListener("input",function(){this.value=this.value.replace(/\\D/g,"").slice(0,2);});}'
            . 'if(year){year.addEventListener("input",function(){this.value=this.value.replace(/\\D/g,"").slice(0,2);});}'
            . 'if(cvv){cvv.addEventListener("input",function(){this.value=this.value.replace(/\\D/g,"").slice(0,3);});}'
            . 'document.querySelectorAll("details.debug").forEach(function(el){el.open=true;});'
            . 'document.getElementById("paytr-direct-form").addEventListener("submit",function(e){var err=document.getElementById("form-error");err.style.display="none";var monthVal=(month&&month.value||"").replace(/\\D/g,"");var yearVal=(year&&year.value||"").replace(/\\D/g,"");var cvvVal=(cvv&&cvv.value||"").replace(/\\D/g,"");var cardVal=(card&&card.value||"").replace(/\\D/g,"");var ownerVal=(document.getElementById("cc_owner").value||\"\").trim();if(cardVal.length<16||monthVal.length!==2||yearVal.length!==2||cvvVal.length<3||ownerVal.length<2){e.preventDefault();err.textContent=\"Kart bilgilerini eksiksiz girmen gerekiyor.\";err.style.display=\"block\";return;}card.value=cardVal;month.value=monthVal;year.value=yearVal;cvv.value=cvvVal;document.getElementById(\"cc_owner\").value=ownerVal;});'
            . '</script></body></html>';

        return response($html)->header('Content-Type', 'text/html; charset=utf-8');
    }

    public function status(Request $request, PaytrPaymentSession $session)
    {
        if ((int) $session->user_id !== (int) $request->user()->id) {
            abort(403, 'Bu islem icin yetkiniz yok.');
        }

        if ($session->status === 'pending' && $session->expires_at && $session->expires_at->isPast()) {
            $session->update([
                'status' => 'expired',
                'failed_reason_message' => $session->failed_reason_message ?: 'Odeme suresi doldu.',
            ]);
            $session->refresh();
        }

        if ($session->status === 'pending' && (string) $request->query('redirect_status') === 'success') {
            DB::transaction(function () use ($session) {
                $lockedSession = PaytrPaymentSession::query()->whereKey($session->id)->lockForUpdate()->first();
                if (!$lockedSession || $lockedSession->status !== 'pending') {
                    return;
                }

                $payload = [
                    'status' => 'success',
                    'total_amount' => (string) ((int) round(((float) $lockedSession->amount) * 100)),
                    'payment_amount' => (string) ((int) round(((float) $lockedSession->amount) * 100)),
                    'payment_type' => $lockedSession->payment_type,
                    'currency' => $lockedSession->currency,
                    'raw' => [
                        'source' => 'mobile_redirect_fallback',
                    ],
                ];

                if ($lockedSession->payment_type === 'room_donation') {
                    $meta = $this->parseRoomDonationMeta((string) $lockedSession->note);

                    UserNotification::query()->create([
                        'user_id' => $lockedSession->psychologist_id,
                        'title' => 'Yeni oda bağışı',
                        'body' => optional($lockedSession->user)->name . ' adlı kullanıcı '
                            . number_format((float) $lockedSession->amount, 2, ',', '.')
                            . ' TL bağış gönderdi.',
                        'data' => [
                            'type' => 'room_donation',
                            'room_id' => $meta['room_id'] ?? null,
                            'room_title' => $meta['room_title'] ?? null,
                            'donor_user_id' => $lockedSession->user_id,
                            'amount' => round((float) $lockedSession->amount, 2),
                        ],
                        'is_read' => false,
                    ]);

                    $lockedSession->update([
                        'status' => 'paid',
                        'paytr_status' => 'success',
                        'payment_type' => $lockedSession->payment_type,
                        'amount_paid' => round((float) $lockedSession->amount, 2),
                        'callback_payload' => $payload,
                        'paid_at' => now(),
                    ]);

                    return;
                }

                if (!$this->slotAvailableForFinalization($lockedSession)) {
                    $lockedSession->update([
                        'status' => 'failed',
                        'paytr_status' => 'success',
                        'payment_type' => $lockedSession->payment_type,
                        'failed_reason_message' => 'Odeme alindi ancak seans saati artik uygun degil. Destek ile iletisime gecin.',
                        'callback_payload' => $payload,
                    ]);
                    return;
                }

                $appointment = Appointment::query()->create([
                    'user_id' => $lockedSession->psychologist_id,
                    'client_user_id' => $lockedSession->user_id,
                    'appointment_type' => 2,
                    'appointment_username' => optional($lockedSession->user)->name,
                    'date' => $lockedSession->date,
                    'start_time' => sprintf('%02d:00', $lockedSession->hour),
                    'appointment_time' => 50,
                    'note' => $lockedSession->note,
                ]);

                CalendarSlot::query()->updateOrCreate(
                    [
                        'user_id' => $lockedSession->psychologist_id,
                        'date' => $lockedSession->date,
                        'hour' => $lockedSession->hour,
                    ],
                    [
                        'status' => 'busy',
                        'client_name' => optional($lockedSession->user)->name,
                        'note' => $lockedSession->note,
                    ]
                );

                $this->notifyAppointmentCreated($appointment, $lockedSession);

                $lockedSession->update([
                    'appointment_id' => $appointment->id,
                    'status' => 'paid',
                    'paytr_status' => 'success',
                    'payment_type' => $lockedSession->payment_type,
                    'amount_paid' => round((float) $lockedSession->amount, 2),
                    'callback_payload' => $payload,
                    'paid_at' => now(),
                ]);
            });

            $session->refresh();
        }

        return response()->json([
            'status' => $session->status,
            'message' => $session->failed_reason_message ?: $this->statusMessage($session->status),
            'appointment_id' => $session->appointment_id,
            'amount' => (float) $session->amount,
            'amount_paid' => $session->amount_paid !== null ? (float) $session->amount_paid : null,
            'currency' => $session->currency,
        ]);
    }

    public function cancel(Request $request, PaytrPaymentSession $session)
    {
        if ((int) $session->user_id !== (int) $request->user()->id) {
            abort(403, 'Bu islem icin yetkiniz yok.');
        }

        if ($session->status !== 'pending') {
            return response()->json([
                'status' => $session->status,
                'message' => $session->failed_reason_message ?: $this->statusMessage($session->status),
            ]);
        }

        $session->update([
            'status' => 'cancelled',
            'failed_reason_message' => 'Kullanici odeme ekranini kapatti.',
        ]);

        return response()->json([
            'status' => 'cancelled',
            'message' => 'Odeme oturumu iptal edildi.',
        ]);
    }

    public function callback(Request $request)
    {
        $post = $request->all();

        try {
            $merchantOid = (string) ($post['merchant_oid'] ?? '');
            $status = (string) ($post['status'] ?? '');
            $totalAmount = (string) ($post['total_amount'] ?? '');
            $hash = (string) ($post['hash'] ?? '');

            Log::info('PayTR callback received', [
                'merchant_oid' => $merchantOid,
                'status' => $status,
                'total_amount' => $totalAmount,
            ]);

            if ($merchantOid === '' || $status === '' || $totalAmount === '' || $hash === '') {
                Log::warning('PayTR callback invalid payload', ['payload' => $post]);
                return response('PAYTR notification failed: invalid payload', 400)->header('Content-Type', 'text/plain');
            }

            $session = PaytrPaymentSession::query()->where('merchant_oid', $merchantOid)->first();
            if (!$session) {
                Log::warning('PayTR callback session not found', ['merchant_oid' => $merchantOid]);
                return response('OK', 200)->header('Content-Type', 'text/plain');
            }

            $expectedHash = $this->paytrService->callbackHash($merchantOid, $status, $totalAmount);
            if (!hash_equals($expectedHash, $hash)) {
                Log::warning('PayTR callback bad hash', ['merchant_oid' => $merchantOid]);
                return response('PAYTR notification failed: bad hash', 400)->header('Content-Type', 'text/plain');
            }

            DB::transaction(function () use ($post, $status, $totalAmount, $session) {
                $lockedSession = PaytrPaymentSession::query()->whereKey($session->id)->lockForUpdate()->first();
                if (!$lockedSession) {
                    return;
                }

                if (in_array($lockedSession->status, ['paid', 'failed', 'expired', 'cancelled'], true)) {
                    return;
                }

                $payload = [
                    'status' => $status,
                    'total_amount' => $totalAmount,
                    'payment_amount' => $post['payment_amount'] ?? null,
                    'payment_type' => $post['payment_type'] ?? null,
                    'failed_reason_code' => $post['failed_reason_code'] ?? null,
                    'failed_reason_msg' => $post['failed_reason_msg'] ?? null,
                    'currency' => $post['currency'] ?? null,
                    'raw' => $post,
                ];

                if ($status === 'success') {
                    if ($lockedSession->payment_type === 'room_donation') {
                        $meta = $this->parseRoomDonationMeta((string) $lockedSession->note);

                        UserNotification::query()->create([
                            'user_id' => $lockedSession->psychologist_id,
                            'title' => 'Yeni oda bağışı',
                            'body' => optional($lockedSession->user)->name . ' adlı kullanıcı '
                                . number_format(((float) $totalAmount) / 100, 2, ',', '.')
                                . ' TL bağış gönderdi.',
                            'data' => [
                                'type' => 'room_donation',
                                'room_id' => $meta['room_id'] ?? null,
                                'room_title' => $meta['room_title'] ?? null,
                                'donor_user_id' => $lockedSession->user_id,
                                'amount' => round(((float) $totalAmount) / 100, 2),
                            ],
                            'is_read' => false,
                        ]);

                        $lockedSession->update([
                            'status' => 'paid',
                            'paytr_status' => $status,
                            'payment_type' => $post['payment_type'] ?? $lockedSession->payment_type,
                            'amount_paid' => round(((float) $totalAmount) / 100, 2),
                            'callback_payload' => $payload,
                            'paid_at' => now(),
                        ]);

                        return;
                    }

                    if (!$this->slotAvailableForFinalization($lockedSession)) {
                        $lockedSession->update([
                            'status' => 'failed',
                            'paytr_status' => $status,
                            'payment_type' => $post['payment_type'] ?? null,
                            'failed_reason_message' => 'Odeme alindi ancak seans saati artik uygun degil. Destek ile iletisime gecin.',
                            'callback_payload' => $payload,
                        ]);
                        return;
                    }

                    $appointment = Appointment::query()->create([
                        'user_id' => $lockedSession->psychologist_id,
                        'client_user_id' => $lockedSession->user_id,
                        'appointment_type' => 2,
                        'appointment_username' => optional($lockedSession->user)->name,
                        'date' => $lockedSession->date,
                        'start_time' => sprintf('%02d:00', $lockedSession->hour),
                        'appointment_time' => 50,
                        'note' => $lockedSession->note,
                        'status' => 'scheduled',
                    ]);

                    CalendarSlot::query()->updateOrCreate(
                        [
                            'user_id' => $lockedSession->psychologist_id,
                            'date' => $lockedSession->date,
                            'hour' => $lockedSession->hour,
                        ],
                        [
                            'status' => 'busy',
                            'client_name' => optional($lockedSession->user)->name,
                            'note' => $lockedSession->note,
                        ]
                    );

                    $this->createAppointmentNotificationsOnly($appointment, $lockedSession);

                    $lockedSession->update([
                        'appointment_id' => $appointment->id,
                        'status' => 'paid',
                        'paytr_status' => $status,
                        'payment_type' => $post['payment_type'] ?? $lockedSession->payment_type,
                        'amount_paid' => round(((float) $totalAmount) / 100, 2),
                        'callback_payload' => $payload,
                        'paid_at' => now(),
                    ]);

                    return;
                }

                $lockedSession->update([
                    'status' => 'failed',
                    'paytr_status' => $status,
                    'payment_type' => $post['payment_type'] ?? $lockedSession->payment_type,
                    'failed_reason_code' => (string) ($post['failed_reason_code'] ?? ''),
                    'failed_reason_message' => (string) ($post['failed_reason_msg'] ?? 'Odeme onaylanmadi.'),
                    'callback_payload' => $payload,
                ]);
            });

            return response('OK', 200)->header('Content-Type', 'text/plain');
        } catch (\Throwable $exception) {
            Log::error('PayTR callback crashed', [
                'message' => $exception->getMessage(),
                'merchant_oid' => $post['merchant_oid'] ?? null,
                'trace' => $exception->getTraceAsString(),
            ]);

            return response('PAYTR notification failed: internal error', 500)->header('Content-Type', 'text/plain');
        }
    }

    public function resultPage(PaytrPaymentSession $session, Request $request)
    {
        $status = (string) $request->query('status', 'pending');
        $title = $status === 'success' ? 'Odeme kontrol ediliyor' : 'Odeme sonucu bekleniyor';
        $subtitle = $status === 'success'
            ? 'Odemeniz alindi. Uygulamaya geri donerek sonucu bekleyin.'
            : 'PayTR sizi geri yonlendirdi. Uygulamaya donerek sonucu kontrol edin.';

        $html = '<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
            . '<title>' . e($title) . '</title>'
            . '<style>body{font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#f7f0ec;color:#402b25;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:24px}main{max-width:420px;background:#fff;border-radius:24px;padding:28px;box-shadow:0 18px 45px rgba(64,43,37,.12);text-align:center}h1{font-size:24px;margin:0 0 12px}p{margin:0;color:#6f564f;line-height:1.55}small{display:block;margin-top:14px;color:#9b8179}</style></head><body><main><h1>'
            . e($title)
            . '</h1><p>'
            . e($subtitle)
            . '</p><small>Oturum: '
            . e($session->session_uuid)
            . '</small></main></body></html>';

        return response($html)->header('Content-Type', 'text/html; charset=utf-8');
    }

    private function resolvePsychologistFee(User $psychologist): float
    {
        $priceColumn = collect(['session_price', 'appointment_fee', 'session_fee', 'price'])
            ->first(fn ($column) => Schema::hasColumn('users', $column));

        if (!$priceColumn) {
            return (float) User::DEFAULT_SESSION_PRICE;
        }

        return round(User::effectiveSessionPrice($psychologist->{$priceColumn}), 2);
    }

    private function resolveAppointmentAmountFromOfferContext(
        int $clientUserId,
        int $psychologistId,
        ?int $complaintId,
        ?int $offerId,
        User $psychologist
    ): float {
        if (!$offerId) {
            return $this->resolvePsychologistFee($psychologist);
        }

        $offer = ComplaintOffer::query()
            ->with('complaint:id,user_id,accepted_offer_id')
            ->find($offerId);

        if (!$offer) {
            throw new RuntimeException('Seçilen teklif bulunamadı.');
        }

        if ((int) $offer->psychologist_id !== $psychologistId) {
            throw new RuntimeException('Teklif seçilen psikoloğa ait değil.');
        }

        if ($complaintId && (int) $offer->complaint_id !== $complaintId) {
            throw new RuntimeException('Teklif seçilen talebe ait değil.');
        }

        $complaint = $offer->complaint ?: Complaint::query()->find($offer->complaint_id);
        if (!$complaint) {
            throw new RuntimeException('Teklife ait talep bulunamadı.');
        }

        if ((int) $complaint->user_id !== $clientUserId) {
            throw new RuntimeException('Bu teklif için ödeme yetkiniz yok.');
        }

        return round((float) ($offer->price ?? 0), 2);
    }

    private function buildDirectHiddenFields(array $payload): string
    {
        $fields = '';
        foreach ($payload as $name => $value) {
            if ($name === '__debug') {
                continue;
            }

            if ($value === null) {
                continue;
            }

            if ($name === 'user_basket') {
                $fields .= '<input type="hidden" name="user_basket" value="' . (string) $value . '">';
                continue;
            }

            $fields .= '<input type="hidden" name="' . e((string) $name) . '" value="' . e((string) $value) . '">';
        }

        return $fields;
    }

    private function slotAvailable(int $psychologistId, string $date, int $hour): bool
    {
        $calendarSlot = CalendarSlot::query()
            ->where('user_id', $psychologistId)
            ->where('date', $date)
            ->where('hour', $hour)
            ->first();

        if ($calendarSlot && $calendarSlot->status !== 'available') {
            return false;
        }

        $hasAppointment = Appointment::query()
            ->where('user_id', $psychologistId)
            ->where('date', $date)
            ->where('start_time', sprintf('%02d:00', $hour))
            ->exists();

        if ($hasAppointment) {
            return false;
        }

        return !PaytrPaymentSession::query()
            ->where('psychologist_id', $psychologistId)
            ->where('date', $date)
            ->where('hour', $hour)
            ->where('status', 'pending')
            ->where(function ($query) {
                $query->whereNull('payment_type')->orWhere('payment_type', '!=', 'room_donation');
            })
            ->where(function ($query) {
                $query->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->exists();
    }

    private function slotAvailableForFinalization(PaytrPaymentSession $session): bool
    {
        $hasAnotherAppointment = Appointment::query()
            ->where('user_id', $session->psychologist_id)
            ->where('date', $session->date)
            ->where('start_time', sprintf('%02d:00', $session->hour))
            ->exists();

        return !$hasAnotherAppointment;
    }

    private function expirePendingSessions(): void
    {
        PaytrPaymentSession::query()
            ->where('status', 'pending')
            ->whereNotNull('expires_at')
            ->where('expires_at', '<=', now())
            ->update([
                'status' => 'expired',
                'failed_reason_message' => 'Odeme suresi doldu.',
            ]);
    }

    private function notifyAppointmentCreated(Appointment $appointment, PaytrPaymentSession $session): void
    {
        $psychologist = $session->psychologist ?: User::find($session->psychologist_id);
        $client = $session->user;
        $psychologistName = optional($psychologist)->name ?? 'Psikolog';
        $clientName = optional($client)->name ?? 'Danışan';
        $dateText = Carbon::parse($appointment->date)->translatedFormat('d F Y');
        $dayDateText = Carbon::parse($appointment->date)->translatedFormat('l, d F Y');
        $timeText = (string) $appointment->start_time;

        if ($session->user_id) {
            $this->expoPushService->createNotification(
                (int) $session->user_id,
                'Randevunuz oluşturuldu',
                "{$psychologistName} ile {$dateText} {$timeText} randevunuz oluşturuldu.",
                [
                    'type' => 'appointment_created',
                    'appointment_id' => (int) $appointment->id,
                    'psychologist_user_id' => (int) $session->psychologist_id,
                    'recipient_role' => 'client',
                ],
                true,
                ['channelId' => 'reminders']
            );
        }

        if ($session->psychologist_id) {
            $this->expoPushService->createNotification(
                (int) $session->psychologist_id,
                'Yeni randevunuz var',
                "{$clientName} adlı danışan {$dayDateText} günü saat {$timeText} için randevu oluşturdu.",
                [
                    'type' => 'appointment_created',
                    'appointment_id' => (int) $appointment->id,
                    'client_user_id' => (int) $session->user_id,
                    'recipient_role' => 'psychologist',
                ],
                true,
                ['channelId' => 'reminders']
            );
        }

        try {
            if ($psychologist && $psychologist->phone) {
                $msg = "Duyona: {$clientName} adlı danışan {$dayDateText} günü saat {$timeText} için sizden randevu aldı.";
                $this->netgsmSmsService->sendMessage((string) $psychologist->phone, $msg);
            }
        } catch (\Throwable $e) {
            // SMS hatası ödeme akışını bozmasın.
        }
    }

    private function createAppointmentNotificationsOnly(Appointment $appointment, PaytrPaymentSession $session): void
    {
        $psychologist = $session->psychologist ?: User::find($session->psychologist_id);
        $client = $session->user;
        $psychologistName = optional($psychologist)->name ?? 'Psikolog';
        $clientName = optional($client)->name ?? 'Danışan';
        $dateText = Carbon::parse($appointment->date)->translatedFormat('d F Y');
        $dayDateText = Carbon::parse($appointment->date)->translatedFormat('l, d F Y');
        $timeText = (string) $appointment->start_time;

        if ($session->user_id) {
            UserNotification::query()->create([
                'user_id' => (int) $session->user_id,
                'title' => 'Randevunuz oluşturuldu',
                'body' => "{$psychologistName} ile {$dateText} {$timeText} randevunuz oluşturuldu.",
                'data' => [
                    'type' => 'appointment_created',
                    'appointment_id' => (int) $appointment->id,
                    'psychologist_user_id' => (int) $session->psychologist_id,
                    'recipient_role' => 'client',
                ],
                'is_read' => false,
            ]);
        }

        if ($session->psychologist_id) {
            UserNotification::query()->create([
                'user_id' => (int) $session->psychologist_id,
                'title' => 'Yeni randevunuz var',
                'body' => "{$clientName} adlı danışan {$dayDateText} günü saat {$timeText} için randevu oluşturdu.",
                'data' => [
                    'type' => 'appointment_created',
                    'appointment_id' => (int) $appointment->id,
                    'client_user_id' => (int) $session->user_id,
                    'recipient_role' => 'psychologist',
                ],
                'is_read' => false,
            ]);
        }
    }

    private function statusMessage(string $status): string
    {
        return match ($status) {
            'pending' => 'Odeme sonucu bekleniyor.',
            'paid' => 'Odeme tamamlandi.',
            'failed' => 'Odeme tamamlanamadi.',
            'expired' => 'Odeme suresi doldu.',
            'cancelled' => 'Odeme oturumu iptal edildi.',
            default => 'Odeme durumu guncelleniyor.',
        };
    }

    private function isVerifiedPsychologist(int $userId): bool
    {
        $allowed = AllowedDepartment::pluck('title')
            ->map(fn ($title) => Str::lower(trim($title)))
            ->toArray();

        if (count($allowed) === 0) {
            return false;
        }

        $educations = UserEducation::where('user_id', $userId)
            ->where('is_approved', true)
            ->get();
        foreach ($educations as $education) {
            $degree = Str::lower((string) $education->degree);
            $field = Str::lower(trim((string) $education->field));
            if (Str::contains($degree, 'lisans') && in_array($field, $allowed, true)) {
                return true;
            }
        }

        return false;
    }

    private function hasAllEducationApproved(int $userId): bool
    {
        $total = UserEducation::where('user_id', $userId)->count();
        if ($total === 0) {
            return false;
        }

        $pending = UserEducation::where('user_id', $userId)
            ->where('is_approved', false)
            ->count();

        return $pending === 0;
    }

    private function buildRoomDonationMeta(Room $room): string
    {
        return '__room_donation__' . json_encode([
            'room_id' => $room->room_id,
            'room_title' => $room->room_title,
        ], JSON_UNESCAPED_UNICODE);
    }

    private function parseRoomDonationMeta(string $note): array
    {
        if (!str_starts_with($note, '__room_donation__')) {
            return [];
        }

        $raw = substr($note, strlen('__room_donation__'));
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }
}
