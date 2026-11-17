<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\PremiumPayment;
use App\Models\Room;
use App\Models\RoomJoinRequest;
use App\Models\UserNotification;
use App\Services\GooglePlaySubscriptionService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

class PremiumPaymentController extends Controller
{
    public function __construct(
        private readonly GooglePlaySubscriptionService $googlePlaySubscriptionService,
    ) {
    }

    public function start(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'plan' => 'required|string|in:monthly,yearly',
        ]);

        $plans = $this->plans();
        $plan = $plans[$data['plan']];
        $provider = $this->platformProvider($request);
        $ready = $provider === 'google_play'
            ? $this->googlePlaySubscriptionService->isConfigured()
            : false;

        $payment = PremiumPayment::query()->create([
            'user_id' => $user->id,
            'plan_code' => $plan['code'],
            'plan_name' => $plan['name'],
            'merchant_oid' => 'STOREPENDING' . $user->id . strtoupper(Str::random(18)),
            'checkout_token' => (string) Str::uuid(),
            'status' => $provider === 'google_play' ? 'pending_store_purchase' : 'integration_pending',
            'provider' => $provider,
            'amount' => $plan['amount'],
            'currency' => 'TRY',
            'store_product_id' => $provider === 'google_play' ? $plan['google_play_product_id'] : null,
            'store_package_name' => $provider === 'google_play' ? $this->googlePlaySubscriptionService->packageName() : null,
            'meta' => [
                'plan_label' => $plan['label'],
                'provider' => $provider,
                'integration_state' => $ready ? 'ready' : 'pending',
                'google_play_public_key_configured' => $this->googlePlaySubscriptionService->hasLicensePublicKey(),
            ],
        ]);

        return response()->json([
            'payment_id' => $payment->id,
            'status' => $payment->status,
            'provider' => $provider,
            'ready' => $ready,
            'product_id' => $plan['google_play_product_id'],
            'package_name' => $this->googlePlaySubscriptionService->packageName(),
            'message' => $this->integrationMessage($provider, 'premium', $ready),
        ], $ready ? 200 : 202);
    }

    public function confirmGoogle(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'payment_id' => 'required|integer|exists:premium_payments,id',
            'plan' => 'required|string|in:monthly,yearly',
            'package_name' => 'required|string|max:255',
            'product_id' => 'required|string|max:255',
            'purchase_token' => 'required|string|max:2048',
            'order_id' => 'nullable|string|max:255',
            'purchase_state' => 'nullable',
            'purchase_payload' => 'nullable|array',
        ]);

        $payment = PremiumPayment::query()
            ->where('id', $data['payment_id'])
            ->where('user_id', $user->id)
            ->firstOrFail();

        if (!$this->googlePlaySubscriptionService->isConfigured()) {
            return response()->json([
                'message' => 'Google Play lisans anahtari tek basina yeterli degil. Backend dogrulamasi icin service account e-posta ve private key alanlarini da tanimlamaliyiz.',
            ], 503);
        }

        if ($data['package_name'] !== $this->googlePlaySubscriptionService->packageName()) {
            return response()->json([
                'message' => 'Gecersiz Android paket adi gonderildi.',
            ], 422);
        }

        $plans = $this->plans();
        $plan = $plans[$data['plan']];

        if ($data['product_id'] !== $plan['google_play_product_id']) {
            return response()->json([
                'message' => 'Gonderilen urun kimligi secilen premium plan ile eslesmiyor.',
            ], 422);
        }

        if ($payment->status === 'paid' && $payment->store_purchase_token === $data['purchase_token']) {
            return response()->json([
                'payment_id' => $payment->id,
                'status' => $payment->status,
                'expires_at' => optional($payment->expires_at)?->toISOString(),
                'message' => 'Premium abonelik zaten aktif.',
            ]);
        }

        try {
            $subscription = $this->googlePlaySubscriptionService->getSubscription(
                $data['package_name'],
                $data['purchase_token'],
            );
            $lineItem = $this->googlePlaySubscriptionService->findLineItemForProduct(
                $subscription,
                $data['product_id'],
            );

            if (!$lineItem) {
                $payment->forceFill([
                    'status' => 'verification_failed',
                    'store_product_id' => $data['product_id'],
                    'store_package_name' => $data['package_name'],
                    'store_purchase_token' => $data['purchase_token'],
                    'provider_order_id' => $data['order_id'] ?: ($subscription['latestOrderId'] ?? null),
                    'meta' => array_merge($payment->meta ?? [], [
                        'verification_error' => 'subscription_line_item_not_found',
                        'purchase_payload' => $data['purchase_payload'] ?? null,
                        'google_subscription' => $subscription,
                    ]),
                ])->save();

                return response()->json([
                    'message' => 'Google Play abonelik satiri bulunamadi. Product ID eslesmesini kontrol etmeliyiz.',
                ], 422);
            }

            $entitlement = $this->resolveEntitlement($subscription, $lineItem);

            if (!$entitlement['is_entitled']) {
                $payment->forceFill([
                    'status' => 'verification_failed',
                    'store_product_id' => $data['product_id'],
                    'store_package_name' => $data['package_name'],
                    'store_purchase_token' => $data['purchase_token'],
                    'provider_order_id' => $data['order_id'] ?: ($subscription['latestOrderId'] ?? null),
                    'meta' => array_merge($payment->meta ?? [], [
                        'verification_error' => 'subscription_not_entitled',
                        'google_subscription' => $subscription,
                        'purchase_payload' => $data['purchase_payload'] ?? null,
                    ]),
                ])->save();

                return response()->json([
                    'message' => 'Google Play aboneligi aktif bir entitlement dondurmuyor. Premium acilmadi.',
                    'subscription_state' => $subscription['subscriptionState'] ?? null,
                ], 422);
            }

            if (($subscription['acknowledgementState'] ?? null) !== 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED') {
                $this->googlePlaySubscriptionService->acknowledgeSubscription(
                    $data['package_name'],
                    $data['product_id'],
                    $data['purchase_token'],
                    'premium-payment:' . $payment->id,
                );
            }

            $expiresAt = $entitlement['expires_at'];

            $payment->forceFill([
                'status' => 'paid',
                'provider' => 'google_play',
                'store_product_id' => $data['product_id'],
                'store_package_name' => $data['package_name'],
                'store_purchase_token' => $data['purchase_token'],
                'provider_order_id' => $data['order_id'] ?: ($subscription['latestOrderId'] ?? null),
                'paid_at' => now(),
                'verified_at' => now(),
                'expires_at' => $expiresAt,
                'meta' => array_merge($payment->meta ?? [], [
                    'plan_label' => $plan['label'],
                    'provider' => 'google_play',
                    'google_subscription' => $subscription,
                    'purchase_payload' => $data['purchase_payload'] ?? null,
                ]),
            ])->save();

            $user->forceFill([
                'is_premium' => true,
                'premium_until' => $expiresAt,
            ])->save();

            return response()->json([
                'payment_id' => $payment->id,
                'status' => $payment->status,
                'expires_at' => optional($expiresAt)?->toISOString(),
                'subscription_state' => $subscription['subscriptionState'] ?? null,
                'message' => 'Google Play satin alma dogrulandi ve premium erisimi acildi.',
            ]);
        } catch (Throwable $exception) {
            $payment->forceFill([
                'status' => 'verification_failed',
                'provider' => 'google_play',
                'store_product_id' => $data['product_id'],
                'store_package_name' => $data['package_name'],
                'store_purchase_token' => $data['purchase_token'],
                'provider_order_id' => $data['order_id'] ?: null,
                'meta' => array_merge($payment->meta ?? [], [
                    'verification_exception' => $exception->getMessage(),
                    'purchase_payload' => $data['purchase_payload'] ?? null,
                ]),
            ])->save();

            return response()->json([
                'message' => 'Google Play dogrulamasi sirasinda hata olustu: ' . $exception->getMessage(),
            ], 502);
        }
    }

    public function status(Request $request, PremiumPayment $payment)
    {
        if ((int) $payment->user_id !== (int) $request->user()->id && $request->user()->role !== 'admin') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $provider = $payment->provider ?: $this->platformProvider($request);
        $ready = $provider === 'google_play'
            ? $this->googlePlaySubscriptionService->isConfigured()
            : false;

        return response()->json([
            'id' => $payment->id,
            'status' => $payment->status,
            'plan_code' => $payment->plan_code,
            'plan_name' => $payment->plan_name,
            'amount' => $payment->amount,
            'currency' => $payment->currency,
            'provider' => $provider,
            'ready' => $ready,
            'product_id' => $payment->store_product_id,
            'package_name' => $payment->store_package_name,
            'message' => $this->integrationMessage($provider, 'premium', $ready),
            'paid_at' => optional($payment->paid_at)?->toISOString(),
            'verified_at' => optional($payment->verified_at)?->toISOString(),
            'expires_at' => optional($payment->expires_at)?->toISOString(),
        ]);
    }

    public function confirmRoomDonationStore(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'room_id' => 'required|string|exists:rooms,room_id',
            'product_id' => 'required|string|max:255',
            'purchase_token' => 'required|string|max:2048',
            'order_id' => 'nullable|string|max:255',
            'package_name' => 'nullable|string|max:255',
            'purchase_state' => 'nullable',
            'purchase_payload' => 'nullable|array',
            'platform' => 'nullable|string|max:50',
            'is_anonymous' => 'sometimes|boolean',
        ]);

        $room = Room::query()
            ->with('user:id,name')
            ->where('room_id', $data['room_id'])
            ->firstOrFail();

        if ((int) $room->user_id === (int) $user->id) {
            return response()->json([
                'message' => 'Kendi odanıza destek gönderemezsiniz.',
            ], 422);
        }

        $products = $this->roomDonationProducts();
        $matchedProduct = collect($products)->firstWhere('product_id', $data['product_id']);

        if (!$matchedProduct) {
            return response()->json([
                'message' => 'Gecersiz destek urunu gonderildi.',
            ], 422);
        }

        return DB::transaction(function () use ($request, $data, $user, $room, $matchedProduct) {
            // Serialize confirmations for the same donor before checking the receipt.
            $user->newQuery()->whereKey($user->id)->lockForUpdate()->firstOrFail();

            $existingPayment = PremiumPayment::query()
                ->where('user_id', $user->id)
                ->where('store_purchase_token', $data['purchase_token'])
                ->first();

            if ($existingPayment && (
                ($existingPayment->meta['type'] ?? null) !== 'room_donation'
                || (string) ($existingPayment->meta['room_id'] ?? '') !== (string) $room->room_id
                || $existingPayment->store_product_id !== $matchedProduct['product_id']
            )) {
                return response()->json(['message' => 'Bu ödeme farklı bir satın alma için kullanılmış.'], 422);
            }

            if ($existingPayment && $existingPayment->status === 'paid') {
                return response()->json([
                    'payment_id' => $existingPayment->id,
                    'donation_id' => 'store-' . $existingPayment->id,
                    'is_anonymous' => (bool) ($existingPayment->meta['is_anonymous'] ?? false),
                    'paid_at' => $existingPayment->paid_at?->toIso8601String(),
                    'status' => $existingPayment->status,
                    'message' => 'Destek odemesi zaten kaydedildi.',
                ]);
            }

            $isAnonymous = (bool) ($existingPayment->meta['is_anonymous'] ?? false)
                || (bool) ($data['is_anonymous'] ?? false)
                || RoomJoinRequest::query()
                    ->where('room_id', $room->id)
                    ->where('requester_id', $user->id)
                    ->where('status', 'approved')
                    ->where('is_anonymous', true)
                    ->exists();
            $donorName = $isAnonymous ? 'Rumuz' : $user->name;
            $donorAvatar = $isAnonymous ? null : ($user->profile_image ?? $user->avatar_url);

            $payment = $existingPayment ?: new PremiumPayment([
                'user_id' => $user->id,
                'plan_code' => 'room_donation_' . $matchedProduct['amount'],
                'plan_name' => 'Oda Bagisi',
                'merchant_oid' => 'STOREDON' . strtoupper(Str::random(18)),
                'checkout_token' => (string) Str::uuid(),
            ]);

            $payment->forceFill([
                'status' => 'paid',
                'provider' => $this->platformProvider($request),
                'amount' => $matchedProduct['amount'],
                'currency' => 'TRY',
                'store_product_id' => $matchedProduct['product_id'],
                'store_package_name' => $data['package_name'] ?? $payment->store_package_name,
                'store_purchase_token' => $data['purchase_token'],
                'provider_order_id' => $data['order_id'] ?? $payment->provider_order_id,
                'paid_at' => now(),
                'verified_at' => now(),
                'meta' => array_merge($payment->meta ?? [], [
                    'type' => 'room_donation',
                    'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    'room_owner_user_id' => $room->user_id,
                    'room_owner_name' => optional($room->user)->name,
                    'donor_user_id' => $user->id,
                    'is_anonymous' => $isAnonymous,
                    'donor_name' => $donorName,
                    'donor_avatar' => $donorAvatar,
                    'duyu_amount' => $matchedProduct['amount'],
                    'purchase_state' => $data['purchase_state'] ?? null,
                    'purchase_payload' => $data['purchase_payload'] ?? null,
                ]),
            ])->save();

            UserNotification::query()->create([
                'user_id' => $room->user_id,
                'title' => 'Yeni oda destegi',
                'body' => $donorName . ' ' . $matchedProduct['amount'] . ' Duyu gönderdi.',
                'data' => [
                    'type' => 'room_donation',
                    'room_id' => $room->room_id,
                    'room_title' => $room->room_title,
                    ...($isAnonymous ? [] : ['donor_user_id' => $user->id]),
                    'is_anonymous' => $isAnonymous,
                    'amount' => $matchedProduct['amount'],
                    'currency' => 'DUYU',
                    'payment_id' => $payment->id,
                ],
                'is_read' => false,
            ]);

            return response()->json([
                'payment_id' => $payment->id,
                'donation_id' => 'store-' . $payment->id,
                'is_anonymous' => $isAnonymous,
                'paid_at' => $payment->paid_at?->toIso8601String(),
                'status' => $payment->status,
                'amount' => $matchedProduct['amount'],
                'message' => 'Duyu destegi kaydedildi.',
            ]);
        });
    }

    private function resolveEntitlement(array $subscription, array $lineItem): array
    {
        $subscriptionState = (string) ($subscription['subscriptionState'] ?? '');
        $expiresAt = isset($lineItem['expiryTime'])
            ? CarbonImmutable::parse($lineItem['expiryTime'])
            : null;

        $isEntitled = in_array($subscriptionState, [
            'SUBSCRIPTION_STATE_ACTIVE',
            'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
        ], true);

        if (!$isEntitled && $subscriptionState === 'SUBSCRIPTION_STATE_CANCELED' && $expiresAt?->isFuture()) {
            $isEntitled = true;
        }

        return [
            'is_entitled' => $isEntitled,
            'expires_at' => $expiresAt,
        ];
    }

    private function platformProvider(Request $request): string
    {
        $raw = strtolower((string) ($request->header('X-Platform') ?: $request->input('platform') ?: $request->userAgent() ?: ''));

        if (str_contains($raw, 'android')) {
            return 'google_play';
        }

        return 'ios_store';
    }

    private function integrationMessage(string $provider, string $scope, bool $ready = false): string
    {
        if ($provider === 'google_play') {
            $platformMessage = $ready
                ? 'Android icin Google Play satin alma ve backend dogrulamasi hazir.'
                : 'Android icin Google Play lisans anahtari alindi ancak backend dogrulamasi icin service account bilgileri de gerekli.';
        } else {
            $platformMessage = 'iPhone icin iOS odeme altyapisi entegre edilecek.';
        }

        return match ($scope) {
            'premium' => 'Premium odeme akisinda PayTR devre disi birakildi. ' . $platformMessage,
            default => 'PayTR odeme akisi devre disi birakildi. ' . $platformMessage,
        };
    }

    private function plans(): array
    {
        return [
            'monthly' => [
                'code' => 'premium_monthly',
                'name' => 'Aylik Paket',
                'label' => 'Duyona Premium Aylik',
                'amount' => 9499,
                'days' => 30,
                'google_play_product_id' => config('services.google_play.premium_monthly_product_id', 'duyona_aylik'),
            ],
            'yearly' => [
                'code' => 'premium_yearly',
                'name' => 'Yillik Paket',
                'label' => 'Duyona Premium Yillik',
                'amount' => 67999,
                'days' => 365,
                'google_play_product_id' => config('services.google_play.premium_yearly_product_id', 'duyona_yillik'),
            ],
        ];
    }

    private function roomDonationProducts(): array
    {
        return [
            [
                'amount' => 50,
                'product_id' => config('services.google_play.donation_50_product_id', 'duyu_50'),
            ],
            [
                'amount' => 100,
                'product_id' => config('services.google_play.donation_100_product_id', 'duyu_100'),
            ],
            [
                'amount' => 200,
                'product_id' => config('services.google_play.donation_200_product_id', 'duyuu_200'),
            ],
        ];
    }
}
