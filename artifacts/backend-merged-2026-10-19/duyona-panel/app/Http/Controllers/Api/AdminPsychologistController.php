<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\ApplicationApproved;
use App\Mail\ApplicationRejected;
use App\Models\AllowedDepartment;
use App\Models\Appointment;
use App\Models\Certificate;
use App\Models\SessionPriceHistory;
use App\Models\UserDeviceToken;
use App\Models\User;
use App\Models\UserCertificate;
use App\Models\UserEducation;
use App\Models\UserAward;
use App\Models\UserMembership;
use App\Models\UserNotification;
use App\Services\NetgsmSmsService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class AdminPsychologistController extends Controller
{
    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    private function syncRoomPermissionForPsychologist(User $psychologist): void
    {
        $psychologist->forceFill([
            'can_create_room' => (bool) $psychologist->is_psychologist_approved
                && Certificate::query()
                    ->where('user_id', $psychologist->id)
                    ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
                    ->exists(),
        ])->save();
    }

    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $psychologists = User::where('role', 'psychologist')
            ->with('serviceAreas')
            ->orderBy('name')
            ->get()
            ->map(function ($user) {
                $educations = UserEducation::where('user_id', $user->id)
                    ->latest()
                    ->get();
                $certificates = UserCertificate::where('user_id', $user->id)
                    ->latest()
                    ->get();

                $appointmentsCount = Appointment::where('user_id', $user->id)->count();
                $clientsCount = Appointment::where('user_id', $user->id)
                    ->whereNotNull('client_user_id')
                    ->distinct('client_user_id')
                    ->count('client_user_id');

                return [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'tax_number' => $user->tax_number,
                    'iban' => $user->iban,
                    'iban_name' => $user->iban_name,
                    'iban_bank' => $user->iban_bank,
                    'bio' => $user->bio,
                    'session_price' => $user->session_price,
                    'created_at' => $user->created_at,
                    'rating_avg' => (float) ($user->rating_avg ?? 0),
                    'rating_count' => (int) ($user->rating_count ?? 0),
                    'appointments_count' => $appointmentsCount,
                    'clients_count' => $clientsCount,
                    'service_areas' => $user->serviceAreas->map(fn ($area) => [
                        'id' => $area->id,
                        'title' => $area->title,
                    ])->values(),
                    'can_create_room' => (bool) $user->can_create_room,
                    'is_psychologist_approved' => (bool) $user->is_psychologist_approved,
                    'show_on_web' => (bool) $user->show_on_web,
                    'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
                    'avatar_url' => $user->avatar_url ? 'storage/' . $user->avatar_url : null,
                    'verified' => $this->isVerifiedPsychologist($user->id),
                    'is_premium' => (bool) $user->is_premium,
                    'premium_until' => $user->premium_until,
                    'is_banned' => (bool) $user->is_banned,
                    'ban_reason' => $user->ban_reason,
                    'banned_at' => $user->banned_at,
                    'is_suspended' => (bool) $user->is_suspended,
                    'suspend_reason' => $user->suspend_reason,
                    'suspended_at' => $user->suspended_at,
                    'suspended_until' => $user->suspended_until,
                    'criminal_record' => $user->criminal_record,
                    'criminal_record_url' => $user->criminal_record ? asset('storage/' . ltrim($user->criminal_record, '/')) : null,
                    'educations' => $educations,
                    'certificates' => $certificates,
                    'memberships' => UserMembership::where('user_id', $user->id)->ordered()->get()->map->toApi()->values(),
                    'awards' => UserAward::where('user_id', $user->id)->ordered()->get()->map->toApi()->values(),
                ];
            });

        return response()->json($psychologists);
    }

    public function updateEducation(Request $request, UserEducation $education)
    {
        $this->ensureAdmin($request);

        $wasApproved = (bool) $education->is_approved;

        $data = $request->validate([
            'school' => 'required|string|max:255',
            'degree' => 'nullable|string|max:255',
            'field' => 'nullable|string|max:255',
            'start_year' => 'nullable|string|max:20',
            'end_year' => 'nullable|string|max:20',
            'is_continue' => 'boolean',
            'is_approved' => 'nullable|boolean',
        ]);

        if (array_key_exists('is_approved', $data)) {
            if ($data['is_approved']) {
                $data['approved_at'] = Carbon::now();
                $data['approved_by'] = $request->user()->id;
            } else {
                $data['approved_at'] = null;
                $data['approved_by'] = null;
            }
        }

        $education->update($data);

        if (!$wasApproved && ($data['is_approved'] ?? false)) {
            $this->sendApprovalNotification($education);
        }

        return response()->json($education);
    }

    public function approveEducation(Request $request, UserEducation $education)
    {
        $this->ensureAdmin($request);

        $education->update([
            'is_approved' => true,
            'approved_at' => Carbon::now(),
            'approved_by' => $request->user()->id,
        ]);

        $this->sendApprovalNotification($education);

        return response()->json($education);
    }

    public function updateRoomPermission(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $data = $request->validate([
            'can_create_room' => 'required|boolean',
        ]);

        $psychologist->update([
            'can_create_room' => (bool) $data['can_create_room'],
        ]);

        return response()->json([
            'id' => $psychologist->id,
            'can_create_room' => (bool) $psychologist->can_create_room,
        ]);
    }

    public function approvePsychologist(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $psychologist->update([
            'is_psychologist_approved' => true,
            // Kademeli komisyon bu tarihten itibaren sayılır (daha önce onaylıysa korunur)
            'psychologist_approved_at' => $psychologist->psychologist_approved_at ?? now(),
            // Ücret boş ya da 0 ise varsayılan seans ücreti atanır
            'session_price' => (int) User::effectiveSessionPrice($psychologist->session_price),
        ]);

        UserEducation::where('user_id', $psychologist->id)
            ->where('is_approved', false)
            ->update([
                'is_approved' => true,
                'approved_at' => Carbon::now(),
                'approved_by' => $request->user()->id,
            ]);

        UserCertificate::where('user_id', $psychologist->id)
            ->where('is_approved', false)
            ->update([
                'is_approved' => true,
                'approved_at' => Carbon::now(),
                'approved_by' => $request->user()->id,
            ]);

        $this->syncRoomPermissionForPsychologist($psychologist->fresh());
        $this->sendPsychologistApprovalNotification($psychologist->fresh());

        // Onay e-postası
        if ($psychologist->email) {
            try {
                Mail::to($psychologist->email)->send(new ApplicationApproved($psychologist->name, 'Psikolog'));
            } catch (\Exception $e) {
                \Log::warning('Psikolog onay e-postası gönderilemedi: ' . $e->getMessage());
            }
        }

        return response()->json([
            'id' => $psychologist->id,
            'is_psychologist_approved' => true,
            'can_create_room' => (bool) $psychologist->fresh()->can_create_room,
        ]);
    }

    public function rejectPsychologist(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $data = $request->validate([
            'reason' => 'nullable|string|max:500',
        ]);

        // Psikolog rolünü user'a çevir ve onayı kaldır
        $psychologist->update([
            'role' => 'user',
            'is_psychologist_approved' => false,
        ]);

        // Bildirim gönder
        UserNotification::create([
            'user_id' => $psychologist->id,
            'title' => 'Psikolog Başvurunuz Reddedildi',
            'body' => $data['reason'] ?? 'Başvurunuz değerlendirilmiş ve reddedilmiştir.',
            'data' => ['type' => 'psychologist_rejected'],
        ]);

        // Red e-postası
        if ($psychologist->email) {
            try {
                Mail::to($psychologist->email)->send(new ApplicationRejected($psychologist->name, 'Psikolog', $data['reason'] ?? null));
            } catch (\Exception $e) {
                \Log::warning('Psikolog red e-postası gönderilemedi: ' . $e->getMessage());
            }
        }

        // Token'ları iptal et (tekrar giriş yapsın)
        $psychologist->tokens()->delete();

        return response()->json(['message' => 'Psikolog başvurusu reddedildi.']);
    }

    public function appointments(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $appointments = Appointment::with(['client:id,name,profile_image,avatar_url'])
            ->where('user_id', $psychologist->id)
            ->orderByDesc('date')
            ->orderByDesc('start_time')
            ->limit(100)
            ->get()
            ->map(function (Appointment $a) {
                return [
                    'id' => $a->id,
                    'date' => $a->date,
                    'start_time' => $a->start_time,
                    'appointment_time' => $a->appointment_time,
                    'status' => $a->status,
                    'appointment_type' => $a->appointment_type,
                    'completed_by_psychologist_at' => $a->completed_by_psychologist_at,
                    'cancelled_at' => $a->cancelled_at,
                    'rating' => $a->rating,
                    'client' => $a->client ? [
                        'id' => $a->client->id,
                        'name' => $a->client->name,
                        'profile_image' => $a->client->profile_image ? 'storage/' . $a->client->profile_image : null,
                    ] : null,
                ];
            });

        return response()->json($appointments);
    }

    public function priceHistory(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $history = SessionPriceHistory::with('changer:id,name')
            ->where('user_id', $psychologist->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(200)
            ->get()
            ->map(fn (SessionPriceHistory $h) => [
                'id' => $h->id,
                'old_price' => $h->old_price,
                'new_price' => $h->new_price,
                'source' => $h->source,
                'changed_by' => $h->changer ? ['id' => $h->changer->id, 'name' => $h->changer->name] : null,
                'created_at' => $h->created_at,
            ]);

        return response()->json([
            'current_price' => $psychologist->session_price,
            'history' => $history,
        ]);
    }

    public function sendCompletionReminder(Request $request, User $psychologist)
    {
        $this->ensureAdmin($request);

        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Kullanıcı psikolog değil.'], 422);
        }

        $message = 'Lütfen eğitim ve sertifika bilgilerinizi doldurunuz ardından onaylanacaksınız.';
        $notificationBody = 'Lütfen eğitim ve sertifika bilgilerinizi doldurunuz ardından onaylanacaksınız.';

        UserNotification::create([
            'user_id' => $psychologist->id,
            'title' => 'Bilgilerinizi Tamamlayın',
            'body' => $notificationBody,
            'data' => [
                'type' => 'profile_completion_reminder',
                'target_role' => 'psychologist',
            ],
            'is_read' => false,
        ]);

        $smsResult = null;
        if ($psychologist->phone) {
            $smsResult = $this->netgsmSmsService->sendMessage((string) $psychologist->phone, $message);
        }

        return response()->json([
            'message' => 'Bildirim gönderildi.',
            'sms_sent' => (bool) ($smsResult['success'] ?? false),
            'sms_detail' => $smsResult['detail'] ?? null,
        ]);
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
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

    private function sendApprovalNotification(UserEducation $education): void
    {
        $title = 'Eğitim Onayı';
        $body = 'Eğitim bilginiz admin tarafından onaylandı.';

        UserNotification::create([
            'user_id' => $education->user_id,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'education_approved',
                'education_id' => $education->id,
            ],
            'is_read' => false,
        ]);

        $tokens = UserDeviceToken::where('user_id', $education->user_id)
            ->where(function ($q) {
                $q->whereNull('app_state')
                    ->orWhere('app_state', '!=', 'active')
                    ->orWhereNull('last_active_at')
                    ->orWhere('last_active_at', '<', now()->subSeconds(90));
            })
            ->pluck('expo_push_token')
            ->filter()
            ->values()
            ->all();

        if (count($tokens) === 0) {
            return;
        }

        $messages = array_map(fn ($token) => [
            'to' => $token,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'education_approved',
                'education_id' => $education->id,
            ],
            'sound' => 'default',
            'priority' => 'high',
        ], $tokens);

        try {
            Http::withHeaders([
                'Content-Type' => 'application/json',
            ])->post('https://exp.host/--/api/v2/push/send', $messages);
        } catch (\Throwable $e) {
            // Sessizce geç, bildirim kayıtları DB'de zaten duruyor.
        }
    }

    private function sendPsychologistApprovalNotification(User $psychologist): void
    {
        $title = 'Onaylandınız';
        $body = 'Psikolog hesabınız onaylandı. Masa yöneticisi olma eğitimini bitirirseniz sohbet odası açabilirsiniz.';

        UserNotification::create([
            'user_id' => $psychologist->id,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'psychologist_approved',
            ],
            'is_read' => false,
        ]);

        if ($psychologist->phone) {
            try {
                $this->netgsmSmsService->sendMessage(
                    (string) $psychologist->phone,
                    'Psikolog hesabınız onaylandı. Masa yöneticisi olma eğitimini bitirirseniz sohbet odası açabilirsiniz.'
                );
            } catch (\Throwable $exception) {
                // SMS hatası onay akışını durdurmasın.
            }
        }
    }
}
