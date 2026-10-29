<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\AppointmentCancelled;
use App\Mail\AppointmentConfirmed;
use App\Models\Appointment;
use App\Models\CalendarSlot;
use App\Models\ClientNote;
use App\Models\ClientTask;
use App\Models\OpenAiSetting;
use App\Models\PaytrPaymentSession;
use App\Models\RefundRequest;
use App\Models\UserNotification;
use App\Models\User;
use App\Services\ExpoPushService;
use App\Services\MarketplacePayoutService;
use App\Services\NetgsmSmsService;
use App\Services\ClaudeInsightService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Mail;

class AppointmentController extends Controller
{
    public function __construct(
        private readonly ExpoPushService $expoPushService,
        private readonly ClaudeInsightService $claudeInsightService,
        private readonly NetgsmSmsService $netgsmSmsService,
        private readonly MarketplacePayoutService $marketplacePayoutService
    ) {
    }

    private function sendAppointmentSms(?int $userId, string $message): void
    {
        if (!$userId) return;
        try {
            $user = User::find($userId);
            if ($user && $user->phone) {
                $this->netgsmSmsService->sendMessage((string) $user->phone, $message);
            }
        } catch (\Throwable $e) {
            // SMS hatası akışı bozmasın
        }
    }

    private function sendAppointmentConfirmationEmail(Appointment $appointment): void
    {
        try {
            $client = $appointment->client_user_id ? User::find($appointment->client_user_id) : null;
            $psychologist = User::find($appointment->user_id);
            if ($client && $client->email && $psychologist) {
                Mail::to($client->email)->send(new AppointmentConfirmed(
                    $client->name,
                    $psychologist->name,
                    Carbon::parse($appointment->date)->translatedFormat('d F Y'),
                    $appointment->start_time,
                ));
            }
        } catch (\Throwable $e) {
            \Log::warning('Randevu onay e-postası gönderilemedi: ' . $e->getMessage());
        }
    }

    private function sendAppointmentCancellationEmail(Appointment $appointment, int $otherUserId, ?string $reason): void
    {
        try {
            $recipient = User::find($otherUserId);
            $psychologist = User::find($appointment->user_id);
            if ($recipient && $recipient->email && $psychologist) {
                Mail::to($recipient->email)->send(new AppointmentCancelled(
                    $recipient->name,
                    $psychologist->name,
                    Carbon::parse($appointment->date)->translatedFormat('d F Y'),
                    $appointment->start_time,
                    $reason,
                ));
            }
        } catch (\Throwable $e) {
            \Log::warning('Randevu iptal e-postası gönderilemedi: ' . $e->getMessage());
        }
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'psychologist_id' => 'required|exists:users,id',
            'appointment_type' => 'required|integer|min:1|max:4',
            'appointment_username' => 'nullable|string|max:255',
            'date' => 'required|date',
            'start_time' => 'required|string|max:10',
            'appointment_time' => 'required|integer|min:1|max:180',
        ]);

        $requestedDateTime = Carbon::parse($data['date'] . ' ' . $data['start_time']);
        if ($requestedDateTime->lt(Carbon::now())) {
            return response()->json(['message' => 'Geçmiş bir saate randevu alınamaz.'], 422);
        }

        $appointment = Appointment::create([
            'user_id' => $data['psychologist_id'],
            'client_user_id' => $request->user()->id,
            'appointment_type' => $data['appointment_type'],
            'appointment_username' => $data['appointment_username'] ?? $request->user()->name,
            'date' => $data['date'],
            'start_time' => $data['start_time'],
            'appointment_time' => $data['appointment_time'],
            'status' => 'scheduled',
        ]);

        // Randevu onay e-postası
        $this->sendAppointmentConfirmationEmail($appointment);

        return response()->json($appointment, 201);
    }

    public function day(Request $request)
    {
        $data = $request->validate([
            'date' => 'required|date',
        ]);

        $appointments = Appointment::where('user_id', $request->user()->id)
            ->where('date', $data['date'])
            ->orderBy('start_time')
            ->get();

        return response()->json($appointments);
    }

    public function my(Request $request)
    {
        $userId = $request->user()->id;

        $appointments = Appointment::with([
            'psychologist:id,name,profile_image,avatar_url',
            'client:id,name,profile_image,avatar_url',
        ])
            ->where(function ($query) use ($userId) {
                $query->where('user_id', $userId)
                    ->orWhere('client_user_id', $userId);
            })
            ->orderBy('date')
            ->orderBy('start_time')
            ->get();

        // Randevu tablosunda fiyat sütunu yok: ödenen tutarı PayTR ödeme kaydından ekle (yoksa null → arayüzde "Kayıtlı değil")
        $odemeler = PaytrPaymentSession::query()
            ->whereIn('appointment_id', $appointments->pluck('id')->all())
            ->where('status', 'paid')
            ->orderBy('id')
            ->get()
            ->keyBy('appointment_id');
        $appointments->each(function ($appointment) use ($odemeler) {
            $odeme = $odemeler->get($appointment->id);
            $appointment->setAttribute('price', $odeme ? (float) ($odeme->amount_paid ?? $odeme->amount) : null);
        });

        return response()->json($appointments);
    }

    public function cancellationProcesses(Request $request)
    {
        $user = $request->user();

        $appointments = Appointment::with(['psychologist:id,name,profile_image,avatar_url'])
            ->where('client_user_id', $user->id)
            ->where('status', 'cancelled')
            ->orderByDesc('cancelled_at')
            ->get();

        $refundsByAppointment = RefundRequest::query()
            ->whereIn('appointment_id', $appointments->pluck('id')->all())
            ->orderByDesc('id')
            ->get()
            ->unique('appointment_id')
            ->keyBy('appointment_id');

        $items = $appointments
            ->map(function (Appointment $appointment) use ($refundsByAppointment) {
                $refund = $refundsByAppointment->get($appointment->id);
                return [
                    'id' => $appointment->id,
                    'date' => $appointment->date,
                    'start_time' => $appointment->start_time,
                    'cancelled_at' => optional($appointment->cancelled_at)?->toISOString(),
                    'refund_amount' => (float) ($appointment->refund_amount ?? 0),
                    'refund_status' => $appointment->refund_status ?: 'none',
                    'refund_request_status' => $refund?->status,
                    'refund_request_created_at' => optional($refund?->created_at)?->toISOString(),
                    'refund_reject_reason' => $refund?->reject_reason,
                    'cancellation_reason' => $appointment->cancellation_reason,
                    'psychologist' => $appointment->psychologist,
                ];
            })
            ->values();

        return response()->json([
            'total_refund_amount' => round((float) $items->sum('refund_amount'), 2),
            'items' => $items,
        ]);
    }

    public function clients(Request $request)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $appointments = Appointment::with(['client:id,name,gender,birth_date,profile_image,avatar_url'])
            ->where('user_id', $user->id)
            ->whereNotNull('client_user_id')
            ->where('status', '!=', 'cancelled')
            ->orderByDesc('date')
            ->orderByDesc('start_time')
            ->get()
            ->groupBy('client_user_id');

        $clients = $appointments
            ->map(function ($rows) {
                $latestAppointment = $rows
                    ->sortByDesc(fn ($item) => ($item->date ?? '') . ' ' . ($item->start_time ?? ''))
                    ->first();
                $firstAppointment = $rows
                    ->sortBy(fn ($item) => ($item->date ?? '') . ' ' . ($item->start_time ?? ''))
                    ->first();

                $client = $latestAppointment?->client;
                if (!$client) {
                    return null;
                }

                $now = now();
                $lastSession = $rows
                    ->filter(function ($item) use ($now) {
                        $when = $item->date && $item->start_time ? Carbon::parse($item->date . ' ' . $item->start_time) : null;
                        return $when && $when->lte($now);
                    })
                    ->sortByDesc(fn ($item) => ($item->date ?? '') . ' ' . ($item->start_time ?? ''))
                    ->first();

                $nextAppointment = $rows
                    ->filter(function ($item) use ($now) {
                        $when = $item->date && $item->start_time ? Carbon::parse($item->date . ' ' . $item->start_time) : null;
                        return $when && $when->gt($now);
                    })
                    ->sortBy(fn ($item) => ($item->date ?? '') . ' ' . ($item->start_time ?? ''))
                    ->first();

                $status = 'pending';
                if ($nextAppointment) {
                    $status = 'active';
                } elseif ($lastSession) {
                    $status = 'completed';
                }

                $age = null;
                if ($client->birth_date) {
                    $age = Carbon::parse($client->birth_date)->age;
                }

                return [
                    'id' => $client->id,
                    'name' => $client->name,
                    'gender' => $client->gender,
                    'birth_date' => $client->birth_date,
                    'age' => $age,
                    'profile_image' => $client->profile_image,
                    'avatar_url' => $client->avatar_url,
                    'first_appointment_date' => $firstAppointment?->date,
                    'first_appointment_time' => $firstAppointment?->start_time,
                    'last_session_date' => $lastSession?->date,
                    'last_session_time' => $lastSession?->start_time,
                    'next_appointment_date' => $nextAppointment?->date,
                    'next_appointment_time' => $nextAppointment?->start_time,
                    'status' => $status,
                    'appointments_count' => $rows->count(),
                ];
            })
            ->filter()
            ->values();

        return response()->json($clients);
    }

    public function clientDetail(Request $request, \App\Models\User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $appointments = Appointment::query()
            ->where('user_id', $user->id)
            ->where('client_user_id', $client->id)
            ->where('status', '!=', 'cancelled')
            ->orderByDesc('date')
            ->orderByDesc('start_time')
            ->get()
            ->map(function (Appointment $appointment) {
                return [
                    'id' => $appointment->id,
                    'date' => $appointment->date,
                    'start_time' => $appointment->start_time,
                    'appointment_time' => $appointment->appointment_time,
                    'status' => $appointment->status,
                    'appointment_type' => $appointment->appointment_type,
                    'appointment_username' => $appointment->appointment_username,
                    'note' => $appointment->note,
                    'rating' => $appointment->rating,
                    'completed_by_psychologist_at' => optional($appointment->completed_by_psychologist_at)?->toISOString(),
                    'completed_by_client_at' => optional($appointment->completed_by_client_at)?->toISOString(),
                ];
            })
            ->values();

        $age = null;
        if ($client->birth_date) {
            $age = Carbon::parse($client->birth_date)->age;
        }

        return response()->json([
            'client' => [
                'id' => $client->id,
                'name' => $client->name,
                'email' => $client->email,
                'phone' => $client->phone,
                'gender' => $client->gender,
                'birth_date' => optional($client->birth_date)?->toDateString(),
                'age' => $age,
                'bio' => $client->bio,
                'profile_image' => $client->profile_image,
                'avatar_url' => $client->avatar_url,
            ],
            'appointments' => $appointments,
        ]);
    }

    public function clientAiInsight(Request $request, \App\Models\User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $settings = OpenAiSetting::query()->first();
        if (!$settings?->enabled || !$settings->api_key) {
            return response()->json(['message' => 'Claude (yapay zeka) ayarları admin panelinden yapılandırılmamış.'], 422);
        }

        $appointments = Appointment::query()
            ->where('user_id', $user->id)
            ->where('client_user_id', $client->id)
            ->where('status', '!=', 'cancelled')
            ->orderByDesc('date')
            ->orderByDesc('start_time')
            ->limit(12)
            ->get([
                'id',
                'date',
                'start_time',
                'appointment_time',
                'status',
                'appointment_type',
                'note',
            ]);

        $notes = ClientNote::query()
            ->where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->latest()
            ->limit(12)
            ->get(['id', 'note', 'created_at']);

        $tasks = ClientTask::query()
            ->where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->latest()
            ->limit(12)
            ->get(['id', 'title', 'description', 'frequency', 'created_at']);

        $analysis = $this->claudeInsightService->analyzeClient([
            // Kişisel veri azaltma (KVKK): kimlik bilgileri (ad, e-posta, telefon, id) dış servise gönderilmez
            'client' => [
                'gender' => $client->gender,
                'birth_date' => optional($client->birth_date)?->toDateString(),
                'age' => $client->birth_date ? Carbon::parse($client->birth_date)->age : null,
                'bio' => $client->bio,
            ],
            'appointments' => $appointments->toArray(),
            'notes' => $notes->toArray(),
            'tasks' => $tasks->toArray(),
        ]);

        return response()->json($analysis);
    }

    public function show(Request $request, Appointment $appointment)
    {
        $userId = $request->user()->id;
        if ($appointment->user_id !== $userId && $appointment->client_user_id !== $userId) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $appointment->load([
            'psychologist:id,name,profile_image,avatar_url',
            'client:id,name,gender,birth_date,profile_image,avatar_url',
            'cancelledBy:id,name',
        ]);

        $client = $appointment->client;
        $category = null;
        if ($appointment->note && str_starts_with($appointment->note, 'Randevu alanı:')) {
            $category = trim(str_replace('Randevu alanı:', '', $appointment->note));
        }
        $age = null;
        if ($client && $client->birth_date) {
            $age = Carbon::parse($client->birth_date)->age;
        }

        $appointmentData = $appointment->toArray();
        $refundRequest = RefundRequest::query()
            ->where('appointment_id', $appointment->id)
            ->latest('id')
            ->first();
        $appointmentData['client_details'] = [
            'id' => $client?->id,
            'name' => $client?->name,
            'gender' => $client?->gender,
            'birth_date' => $client?->birth_date,
            'profile_image' => $client?->profile_image,
            'avatar_url' => $client?->avatar_url,
            'age' => $age,
            'category' => $category,
        ];
        $appointmentData['refund_amount'] = (float) ($appointment->refund_amount ?? $this->resolveRefundAmount($appointment));
        $appointmentData['refund_request_status'] = $refundRequest?->status;
        $appointmentData['refund_reject_reason'] = $refundRequest?->reject_reason;
        $appointmentData['can_cancel_until'] = $this->appointmentStartAt($appointment)?->copy()->subHours(24)?->toISOString();

        return response()->json($appointmentData);
    }

    public function reschedule(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if (!$this->isParticipant($appointment, $user->id)) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (!$this->canManageAppointment($appointment)) {
            return response()->json(['message' => 'Bu randevu için işlem yapılamaz.'], 422);
        }

        if (!$this->isBeforeCancellationWindow($appointment)) {
            return response()->json(['message' => 'Randevu yalnızca seansa 24 saatten fazla zaman varken ertelenebilir.'], 422);
        }

        $data = $request->validate([
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
        ]);

        $newStart = Carbon::parse($data['date'] . ' ' . sprintf('%02d:00:00', $data['hour']));
        if ($newStart->lt(now())) {
            return response()->json(['message' => 'Geçmiş bir saate randevu ertelenemez.'], 422);
        }

        if (!$this->slotAvailableForAppointment($appointment, $data['date'], (int) $data['hour'])) {
            return response()->json(['message' => 'Seçtiğiniz yeni saat uygun değil.'], 422);
        }

        $oldDate = $appointment->date;
        $oldTime = $appointment->start_time;

        $appointment->update([
            'date' => $data['date'],
            'start_time' => sprintf('%02d:00', $data['hour']),
            'rescheduled_at' => now(),
            'rescheduled_from_date' => $oldDate,
            'rescheduled_from_time' => $oldTime,
            'status' => 'scheduled',
        ]);

        $this->releaseSlotIfUnused($appointment->user_id, $oldDate, (int) Carbon::parse($oldTime)->format('H'), $appointment->id);
        $this->markSlotBusy($appointment);

        $otherUserId = (int) $user->id === (int) $appointment->user_id ? $appointment->client_user_id : $appointment->user_id;
        if ($otherUserId) {
            $newDateStr = Carbon::parse($appointment->date)->translatedFormat('d F Y');
            UserNotification::create([
                'user_id' => $otherUserId,
                'title' => 'Randevu ertelendi',
                'body' => 'Randevu tarihi güncellendi. Yeni tarih: ' . $newDateStr . ' ' . $appointment->start_time,
                'data' => [
                    'type' => 'appointment_rescheduled',
                    'appointment_id' => $appointment->id,
                ],
                'is_read' => false,
            ]);

            $this->sendAppointmentSms(
                $otherUserId,
                'Randevunuz ertelendi. Yeni tarih: ' . $newDateStr . ' ' . $appointment->start_time . '. Duyona'
            );
        }

        return response()->json([
            'message' => 'Randevu başarıyla ertelendi.',
            'appointment' => $appointment->fresh(['psychologist:id,name,profile_image,avatar_url', 'client:id,name']),
        ]);
    }

    public function cancel(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if (!$this->isParticipant($appointment, $user->id)) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (!$this->canManageAppointment($appointment)) {
            return response()->json(['message' => 'Bu randevu için işlem yapılamaz.'], 422);
        }

        if (!$this->isBeforeCancellationWindow($appointment)) {
            return response()->json(['message' => 'Randevu yalnızca seansa 24 saatten fazla zaman varken iptal edilebilir.'], 422);
        }

        $data = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        $refundAmount = $this->resolveRefundAmount($appointment);

        $appointment->update([
            'status' => 'cancelled',
            'cancelled_at' => now(),
            'cancelled_by_user_id' => $user->id,
            'cancellation_reason' => $data['reason'] ?? 'Kullanıcı tarafından iptal edildi.',
            'refund_amount' => $refundAmount,
            'refund_status' => $refundAmount > 0 ? 'full_pending' : 'none',
        ]);

        if ($refundAmount > 0) {
            RefundRequest::updateOrCreate(
                [
                    'appointment_id' => $appointment->id,
                    'user_id' => $appointment->client_user_id,
                ],
                [
                    'psychologist_id' => $appointment->user_id,
                    'amount' => $refundAmount,
                    'cancel_reason' => $data['reason'] ?? 'Kullanıcı tarafından iptal edildi.',
                    'appointment_date' => $this->appointmentStartAt($appointment) ?? Carbon::parse($appointment->date . ' ' . $appointment->start_time),
                    'cancelled_at' => now(),
                    'session_type' => 'Online Seans',
                    'session_number' => 1,
                    'payment_method' => 'Kredi Kartı',
                    'card_last4' => null,
                    'status' => 'pending',
                    'reject_reason' => null,
                    'processed_by' => null,
                    'processed_at' => null,
                    'paytr_refund_reference_no' => null,
                    'paytr_refund_payload' => null,
                    'paytr_refund_error' => null,
                    'paytr_refunded_at' => null,
                ]
            );
        }

        $this->releaseSlotIfUnused($appointment->user_id, $appointment->date, (int) Carbon::parse($appointment->start_time)->format('H'), $appointment->id);

        $clientId = $appointment->client_user_id;
        $psychologistId = $appointment->user_id;
        $otherUserId = (int) $user->id === (int) $psychologistId ? $clientId : $psychologistId;
        $notificationTitle = 'Randevu iptal edilmiştir';
        $notificationBody = $refundAmount > 0
            ? 'Randevu iptal edilmiştir. Ödenen tutar için iade talebi oluşturuldu.'
            : 'Randevu iptal edilmiştir.';
        $notificationData = [
            'type' => 'appointment_cancelled',
            'appointment_id' => $appointment->id,
            'refund_amount' => $refundAmount,
        ];

        $participantIds = collect([$clientId, $psychologistId])
            ->filter(fn ($id) => filled($id))
            ->unique()
            ->values();

        foreach ($participantIds as $participantId) {
            $this->expoPushService->createNotification(
                (int) $participantId,
                $notificationTitle,
                $notificationBody,
                $notificationData
            );
        }

        if ($otherUserId) {
            $iadeMetni = $refundAmount > 0 ? 'Ödenen tutarın tamamı iade sürecine alındı.' : '';

            $randevuTarih = Carbon::parse($appointment->date)->translatedFormat('d F Y') . ' ' . $appointment->start_time;
            $this->sendAppointmentSms(
                $otherUserId,
                $randevuTarih . ' tarihli randevunuz iptal edildi. ' . $iadeMetni . ' Duyona'
            );

            // İptal e-postası
            $this->sendAppointmentCancellationEmail($appointment, $otherUserId, $data['reason'] ?? null);
        }

        return response()->json([
            'message' => $refundAmount > 0
                ? 'Randevu iptal edildi. İade talebi oluşturuldu.'
                : 'Randevu iptal edildi.',
            'refund_amount' => $refundAmount,
            'refund_status' => $appointment->refund_status,
            'appointment' => $appointment->fresh(['psychologist:id,name,profile_image,avatar_url', 'client:id,name']),
        ]);
    }

    public function complete(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if ($appointment->user_id !== $user->id || $user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (!$appointment->completed_by_psychologist_at || !$appointment->completion_requested_at) {
            $appointment->update([
                'completed_by_psychologist_at' => $appointment->completed_by_psychologist_at ?: now(),
                'completion_requested_at' => now(),
            ]);
        }

        if ($appointment->client_user_id) {
            \App\Models\UserNotification::create([
                'user_id' => $appointment->client_user_id,
                'title' => 'Randevu tamamlandı',
                'body' => 'Psikolog görüşmeyi tamamladı. Değerlendirme ekranına geçebilirsiniz.',
                'data' => [
                    'type' => 'appointment_complete_request',
                    'appointment_id' => $appointment->id,
                ],
            ]);

            $this->publishAblyEvent($appointment->id, 'complete_request', [
                'appointment_id' => $appointment->id,
                'completed_by_psychologist_at' => $appointment->completed_by_psychologist_at?->toISOString(),
                'completion_requested_at' => $appointment->completion_requested_at?->toISOString(),
            ]);
        }

        return response()->json($appointment);
    }

    public function confirmCompletion(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if ($appointment->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (!$appointment->completed_by_psychologist_at) {
            return response()->json(['message' => 'Psikolog onayı bekleniyor.'], 422);
        }

        if (!$appointment->completed_by_client_confirmed_at) {
            $appointment->update(['completed_by_client_confirmed_at' => now()]);
        }

        try {
            $this->marketplacePayoutService->queueAppointmentPayout($appointment->fresh(['psychologist']));
        } catch (\Throwable $exception) {
            \Log::warning('Marketplace payout queue oluşturulamadı', [
                'appointment_id' => $appointment->id,
                'error' => $exception->getMessage(),
            ]);
        }

        if ($appointment->user_id) {
            \App\Models\UserNotification::create([
                'user_id' => $appointment->user_id,
                'title' => 'Randevu onaylandı',
                'body' => 'Danışan randevuyu onayladı.',
                'data' => [
                    'type' => 'appointment_complete_confirmed',
                    'appointment_id' => $appointment->id,
                ],
            ]);
        }

        return response()->json($appointment);
    }

    public function rate(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if ($appointment->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (!$appointment->completed_by_psychologist_at) {
            return response()->json(['message' => 'Randevu tamamlanmadan değerlendirme yapılamaz.'], 422);
        }

        $data = $request->validate([
            'rating' => 'required|integer|min:1|max:5',
            'rating_tags' => 'nullable|array',
            'rating_tags.*' => 'string|max:50',
            'rating_note' => 'nullable|string|max:2000',
            'rating_anonymous' => 'nullable|boolean',
        ]);

        $appointment->update([
            'rating' => $data['rating'],
            'rating_tags' => $data['rating_tags'] ?? [],
            'rating_note' => $data['rating_note'] ?? null,
            'rating_anonymous' => (bool) ($data['rating_anonymous'] ?? false),
            'completed_by_client_at' => now(),
        ]);

        // Degerlendirme = seansin gerceklestiginin onayidir -> psikolog odemesini kuyruga al.
        if (!$appointment->completed_by_client_confirmed_at) {
            $appointment->update(['completed_by_client_confirmed_at' => now()]);
            try {
                $this->marketplacePayoutService->queueAppointmentPayout(
                    $appointment->fresh(['psychologist'])
                );
            } catch (\Throwable $exception) {
                \Log::warning('Marketplace payout queue oluşturulamadı (rate)', [
                    'appointment_id' => $appointment->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        if ($appointment->user_id) {
            $stats = Appointment::query()
                ->where('user_id', $appointment->user_id)
                ->whereNotNull('rating')
                ->selectRaw('AVG(rating) as avg_rating, COUNT(*) as rating_count')
                ->first();

            $appointment->psychologist?->update([
                'rating_avg' => round((float) ($stats->avg_rating ?? 0), 2),
                'rating_count' => (int) ($stats->rating_count ?? 0),
            ]);

            \App\Models\UserNotification::create([
                'user_id' => $appointment->user_id,
                'title' => 'Yeni değerlendirme',
                'body' => 'Bir danışanınız görüşmeyi değerlendirdi.',
                'data' => [
                    'type' => 'appointment_rating_received',
                    'appointment_id' => $appointment->id,
                ],
            ]);
        }

        return response()->json($appointment);
    }

    private function isParticipant(Appointment $appointment, int $userId): bool
    {
        return (int) $appointment->user_id === $userId || (int) $appointment->client_user_id === $userId;
    }

    private function canManageAppointment(Appointment $appointment): bool
    {
        return $appointment->status !== 'cancelled' && !$appointment->completed_by_psychologist_at;
    }

    private function isBeforeCancellationWindow(Appointment $appointment): bool
    {
        $start = $this->appointmentStartAt($appointment);
        return $start ? $start->greaterThan(now()->addHours(24)) : false;
    }

    private function appointmentStartAt(Appointment $appointment): ?Carbon
    {
        if (!$appointment->date || !$appointment->start_time) {
            return null;
        }

        return Carbon::parse($appointment->date . ' ' . $appointment->start_time);
    }

    private function resolveRefundAmount(Appointment $appointment): float
    {
        $session = PaytrPaymentSession::query()
            ->where('appointment_id', $appointment->id)
            ->where('status', 'paid')
            ->latest('id')
            ->first();

        if (!$session) {
            return 0;
        }

        return round((float) ($session->amount_paid ?? $session->amount ?? 0), 2);
    }

    private function slotAvailableForAppointment(Appointment $appointment, string $date, int $hour): bool
    {
        $existingSlot = CalendarSlot::query()
            ->where('user_id', $appointment->user_id)
            ->where('date', $date)
            ->where('hour', $hour)
            ->first();

        if ($existingSlot && $existingSlot->status !== 'available') {
            $sameSlot = $appointment->date === $date
                && (int) Carbon::parse($appointment->start_time)->format('H') === $hour;
            if (!$sameSlot) {
                return false;
            }
        }

        $otherAppointmentExists = Appointment::query()
            ->where('user_id', $appointment->user_id)
            ->whereDate('date', $date)
            ->where('start_time', sprintf('%02d:00', $hour))
            ->where('id', '!=', $appointment->id)
            ->where('status', '!=', 'cancelled')
            ->exists();

        return !$otherAppointmentExists;
    }

    private function markSlotBusy(Appointment $appointment): void
    {
        CalendarSlot::query()->updateOrCreate(
            [
                'user_id' => $appointment->user_id,
                'date' => $appointment->date,
                'hour' => (int) Carbon::parse($appointment->start_time)->format('H'),
            ],
            [
                'status' => 'busy',
                'client_name' => optional($appointment->client)->name ?: $appointment->appointment_username,
                'note' => $appointment->note,
            ]
        );
    }

    private function releaseSlotIfUnused(int $psychologistId, string $date, int $hour, int $ignoredAppointmentId): void
    {
        $stillBusy = Appointment::query()
            ->where('user_id', $psychologistId)
            ->whereDate('date', $date)
            ->where('start_time', sprintf('%02d:00', $hour))
            ->where('id', '!=', $ignoredAppointmentId)
            ->where('status', '!=', 'cancelled')
            ->exists();

        if ($stillBusy) {
            return;
        }

        CalendarSlot::query()->updateOrCreate(
            [
                'user_id' => $psychologistId,
                'date' => $date,
                'hour' => $hour,
            ],
            [
                'status' => 'available',
                'client_name' => null,
                'note' => null,
            ]
        );
    }

    private function publishAblyEvent(int $appointmentId, string $name, array $payload): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) {
            return;
        }

        $parts = explode(':', $key, 2);
        if (count($parts) !== 2) {
            return;
        }

        [$keyName, $keySecret] = $parts;
        $channel = 'appointment:' . $appointmentId;

        \Illuminate\Support\Facades\Http::asJson()
            ->withBasicAuth($keyName, $keySecret)
            ->post("https://rest.ably.io/channels/{$channel}/messages", [
                'name' => $name,
                'data' => $payload,
            ])
            ->throwIfServerError();
    }
}
