<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\ApplicationApproved;
use App\Mail\ApplicationRejected;
use App\Models\Certificate;
use App\Models\CourseExamSubmission;
use App\Models\Lesson;
use App\Models\LessonVideo;
use App\Models\PaytrPaymentSession;
use App\Models\PremiumPayment;
use App\Models\Room;
use App\Models\User;
use App\Models\UserCertificate;
use App\Models\UserEducation;
use App\Models\UserNotification;
use App\Models\VideoCompletion;
use App\Models\VideoProgress;
use App\Services\NetgsmSmsService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\Request;

class AdminUserController extends Controller
{
    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    public function index(Request $request)
    {
        $this->ensureAdmin($request);

        $query = trim((string) $request->input('q', ''));
        // scope:
        // - 'all'
        // - 'room_manager' => sadece bekleyen masa yöneticisi başvuruları
        // - 'room_manager_all' => bekleyen + onaylanan + reddedilen masa yöneticisi kayıtları
        $scope = $request->input('scope', 'all');
        $withRoomStats = str_starts_with((string) $scope, 'room_manager');

        $users = User::query()
            ->when($scope === 'room_manager', fn ($b) => $b
                ->whereIn('role', ['user', 'psychologist'])
                ->where('applied_room_manager', true))
            ->when($scope === 'room_manager_all', fn ($b) => $b
                ->whereIn('role', ['user', 'psychologist'])
                ->where(function ($q) {
                    $q->where('applied_room_manager', true)
                      ->orWhere('is_room_manager_candidate', true)
                      ->orWhereNotNull('room_manager_rejected_at');
                }))
            ->when($scope === 'room_manager_history', fn ($b) => $b
                ->whereIn('role', ['user', 'psychologist'])
                ->where(function ($q) {
                    $q->where('is_room_manager_candidate', true)
                      ->orWhereNotNull('room_manager_rejected_at');
                }))
            ->when(!in_array($scope, ['room_manager', 'room_manager_all', 'room_manager_history']), fn ($b) => $b->where('role', 'user'))
            ->when($query !== '', function ($builder) use ($query) {
                $builder->where(function ($subQuery) use ($query) {
                    $subQuery
                        ->where('name', 'like', '%' . $query . '%')
                        ->orWhere('username', 'like', '%' . $query . '%')
                        ->orWhere('email', 'like', '%' . $query . '%')
                        ->orWhere('phone', 'like', '%' . $query . '%');
                });
            })
            ->orderBy('name')
            ->get()
            ->map(function (User $user) use ($withRoomStats) {
                $row = [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'email' => $user->email,
                    'phone' => $user->phone,
                    'created_at' => $user->created_at,
                    'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
                    'avatar_url' => $user->avatar_url ? 'storage/' . $user->avatar_url : null,
                    'is_room_manager_candidate' => (bool) $user->is_room_manager_candidate,
                    'applied_room_manager' => (bool) $user->applied_room_manager,
                    'room_manager_document_url' => $user->room_manager_document_path
                        ? \Illuminate\Support\Facades\Storage::disk('public')->url($user->room_manager_document_path)
                        : null,
                    'room_manager_rejected_at' => $user->room_manager_rejected_at,
                    'room_manager_rejection_reason' => $user->room_manager_rejection_reason,
                    'room_manager_application_note' => $user->room_manager_application_note,
                    'room_manager_approved_at' => $user->room_manager_approved_at,
                    'role' => $user->role,
                    'is_premium' => (bool) $user->is_premium,
                    'premium_until' => $user->premium_until,
                    'can_create_room' => (bool) $user->can_create_room,
                    'is_banned' => (bool) $user->is_banned,
                    'ban_reason' => $user->ban_reason,
                    'banned_at' => $user->banned_at,
                    'is_suspended' => (bool) $user->is_suspended,
                    'suspend_reason' => $user->suspend_reason,
                    'suspended_at' => $user->suspended_at,
                    'suspended_until' => $user->suspended_until,
                    'educations' => UserEducation::where('user_id', $user->id)->latest()->get(),
                    'certificates' => UserCertificate::where('user_id', $user->id)->latest()->get(),
                ];

                // Masa yöneticisi ekranı için: açtığı oda sayısı ve oda bağışlarından toplanan tutar
                if ($withRoomStats) {
                    $paytrDonations = (float) PaytrPaymentSession::query()
                        ->where('psychologist_id', $user->id)
                        ->where('payment_type', 'room_donation')
                        ->where('status', 'paid')
                        ->sum('amount_paid');
                    $storeDonations = (float) PremiumPayment::query()
                        ->where('status', 'paid')
                        ->where('plan_code', 'like', 'room_donation_%')
                        ->where('meta->room_owner_user_id', $user->id)
                        ->sum('amount');

                    $row['rooms_count'] = Room::where('user_id', $user->id)->count();
                    $row['donations_total'] = round($paytrDonations + $storeDonations, 2);
                }

                return $row;
            })
            ->values();

        return response()->json($users);
    }

    public function rejectRoomManagerApplication(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        if (!$user->applied_room_manager && !$user->is_room_manager_candidate) {
            return response()->json(['message' => 'Bu kullanıcı masa yöneticisi başvurusunda bulunmadı.'], 422);
        }

        $data = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        $user->update([
            'applied_room_manager' => false,
            'is_room_manager_candidate' => false,
            'room_manager_rejected_at' => Carbon::now(),
            'room_manager_rejection_reason' => $data['reason'] ?? null,
        ]);

        // Red e-postası
        if ($user->email) {
            try {
                Mail::to($user->email)->send(new ApplicationRejected($user->name, 'Masa Yöneticisi', $data['reason'] ?? null));
            } catch (\Exception $e) {
                \Log::warning('Masa yöneticisi red e-postası gönderilemedi: ' . $e->getMessage());
            }
        }

        return response()->json([
            'id' => $user->id,
            'applied_room_manager' => false,
            'is_room_manager_candidate' => false,
            'room_manager_rejected_at' => $user->fresh()->room_manager_rejected_at,
            'room_manager_rejection_reason' => $user->fresh()->room_manager_rejection_reason,
        ]);
    }

    public function updateRoomManagerCandidate(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        if (!in_array($user->role, ['user', 'psychologist'])) {
            return response()->json(['message' => 'Bu kullanıcı aday yapılamaz.'], 422);
        }

        $data = $request->validate([
            'is_room_manager_candidate' => 'required|boolean',
        ]);

        $user->update([
            'is_room_manager_candidate' => (bool) $data['is_room_manager_candidate'],
            'applied_room_manager' => false,
        ]);

        if ($user->is_room_manager_candidate) {
            UserEducation::where('user_id', $user->id)
                ->where('is_approved', false)
                ->update([
                    'is_approved' => true,
                    'approved_at' => Carbon::now(),
                    'approved_by' => $request->user()->id,
                ]);

            UserCertificate::where('user_id', $user->id)
                ->where('is_approved', false)
                ->update([
                    'is_approved' => true,
                    'approved_at' => Carbon::now(),
                    'approved_by' => $request->user()->id,
                ]);

            $this->sendApprovalNotification($user);

            // Onay e-postası
            if ($user->email) {
                try {
                    Mail::to($user->email)->send(new ApplicationApproved($user->name, 'Masa Yöneticisi'));
                } catch (\Exception $e) {
                    \Log::warning('Masa yöneticisi onay e-postası gönderilemedi: ' . $e->getMessage());
                }
            }
        }

        $user->update([
            'can_create_room' => (bool) $user->is_room_manager_candidate
                && Certificate::query()
                    ->where('user_id', $user->id)
                    ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
                    ->exists(),
        ]);

        return response()->json([
            'id' => $user->id,
            'is_room_manager_candidate' => (bool) $user->is_room_manager_candidate,
            'can_create_room' => (bool) $user->can_create_room,
        ]);
    }

    public function resetRoomManagerProgress(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        if (!in_array($user->role, ['user', 'psychologist'])) {
            return response()->json(['message' => 'Bu kullanıcı için masa yöneticisi sıfırlaması yapılamaz.'], 422);
        }

        $roomTrainingCourseIds = Certificate::query()
            ->where('user_id', $user->id)
            ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
            ->pluck('course_id')
            ->filter()
            ->values();

        $roomTrainingVideoIds = LessonVideo::query()
            ->whereIn('lesson_id', Lesson::query()->whereHas('course', fn ($query) => $query->where('is_room_training', true))->pluck('id'))
            ->pluck('id');

        DB::transaction(function () use ($user, $roomTrainingCourseIds, $roomTrainingVideoIds) {
            VideoCompletion::query()
                ->where('user_id', $user->id)
                ->whereIn('lesson_video_id', $roomTrainingVideoIds)
                ->delete();

            VideoProgress::query()
                ->where('user_id', $user->id)
                ->whereIn('lesson_video_id', $roomTrainingVideoIds)
                ->delete();

            $submissions = CourseExamSubmission::query()
                ->where('user_id', $user->id)
                ->where(function ($query) use ($roomTrainingCourseIds) {
                    $query->where('exam_type', 'room_training_final');
                    if ($roomTrainingCourseIds->isNotEmpty()) {
                        $query->orWhereIn('course_id', $roomTrainingCourseIds);
                    }
                })
                ->get();

            foreach ($submissions as $submission) {
                $submission->answers()->delete();
                $submission->delete();
            }

            $certificates = Certificate::query()
                ->where('user_id', $user->id)
                ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
                ->get();

            foreach ($certificates as $certificate) {
                if ($certificate->file_path) {
                    Storage::disk('public')->delete($certificate->file_path);
                }
                $certificate->delete();
            }

            $user->update([
                'applied_room_manager' => false,
                'is_room_manager_candidate' => false,
                'room_manager_rejected_at' => null,
                'room_manager_rejection_reason' => null,
                'can_create_room' => false,
            ]);
        });

        UserNotification::create([
            'user_id' => $user->id,
            'title' => 'Masa Yöneticisi Süreciniz Sıfırlandı',
            'body' => 'Admin tarafından masa yöneticisi eğitiminiz sıfırlandı. Tekrar başvurup eğitimleri ve final sınavını baştan tamamlamanız gerekmektedir.',
            'data' => ['type' => 'room_manager_reset'],
            'is_read' => false,
        ]);

        return response()->json([
            'message' => 'Masa yöneticisi eğitimi ve yetkileri sıfırlandı.',
            'id' => $user->id,
            'applied_room_manager' => false,
            'is_room_manager_candidate' => false,
            'can_create_room' => false,
        ]);
    }

    public function updateCertificateApproval(Request $request, UserCertificate $certificate)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'is_approved' => 'required|boolean',
        ]);

        $certificate->update([
            'is_approved' => (bool) $data['is_approved'],
            'approved_at' => $data['is_approved'] ? Carbon::now() : null,
            'approved_by' => $data['is_approved'] ? $request->user()->id : null,
        ]);

        return response()->json($certificate->fresh());
    }

    public function updateEducationApproval(Request $request, UserEducation $education)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'is_approved' => 'required|boolean',
        ]);

        $education->update([
            'is_approved' => (bool) $data['is_approved'],
            'approved_at' => $data['is_approved'] ? Carbon::now() : null,
            'approved_by' => $data['is_approved'] ? $request->user()->id : null,
        ]);

        return response()->json($education->fresh());
    }

    public function pendingCertificates(Request $request)
    {
        $this->ensureAdmin($request);

        return response()->json(
            UserCertificate::with('user:id,name,role,profile_image,avatar_url')
                ->where('is_approved', false)
                ->orderByDesc('created_at')
                ->get()
                ->map(fn ($c) => [
                    'id' => $c->id,
                    'user_id' => $c->user_id,
                    'user_name' => $c->user?->name,
                    'user_role' => $c->user?->role,
                    'title' => $c->title,
                    'organization' => $c->organization,
                    'year' => $c->year,
                    'file_path' => $c->file_path,
                    'file_url' => $c->file_path ? \Illuminate\Support\Facades\Storage::disk('public')->url($c->file_path) : null,
                    'created_at' => $c->created_at,
                ])
        );
    }

    public function pendingEducations(Request $request)
    {
        $this->ensureAdmin($request);

        return response()->json(
            UserEducation::with('user:id,name,role,profile_image,avatar_url')
                ->where('is_approved', false)
                ->orderByDesc('created_at')
                ->get()
                ->map(fn ($e) => [
                    'id' => $e->id,
                    'user_id' => $e->user_id,
                    'user_name' => $e->user?->name,
                    'user_role' => $e->user?->role,
                    'school' => $e->school,
                    'degree' => $e->degree,
                    'field' => $e->field,
                    'start_year' => $e->start_year,
                    'end_year' => $e->end_year,
                    'is_continue' => (bool) $e->is_continue,
                    'diploma_path' => $e->diploma_path,
                    'diploma_url' => $e->diploma_path ? \Illuminate\Support\Facades\Storage::disk('public')->url($e->diploma_path) : null,
                    'created_at' => $e->created_at,
                ])
        );
    }

    public function sendCompletionReminder(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        if ($user->role !== 'user') {
            return response()->json(['message' => 'Sadece öğrenciler için bildirim gönderilebilir.'], 422);
        }

        $message = 'Lütfen eğitim ve sertifika bilgilerinizi doldurunuz ardından onaylanacaksınız.';
        $notificationBody = 'Lütfen eğitim ve sertifika bilgilerinizi doldurunuz ardından onaylanacaksınız.';

        UserNotification::create([
            'user_id' => $user->id,
            'title' => 'Bilgilerinizi Tamamlayın',
            'body' => $notificationBody,
            'data' => [
                'type' => 'profile_completion_reminder',
                'target_role' => 'student',
            ],
            'is_read' => false,
        ]);

        $smsResult = null;
        if ($user->phone) {
            $smsResult = $this->netgsmSmsService->sendMessage((string) $user->phone, $message);
        }

        return response()->json([
            'message' => 'Bildirim gönderildi.',
            'sms_sent' => (bool) ($smsResult['success'] ?? false),
            'sms_detail' => $smsResult['detail'] ?? null,
        ]);
    }

    public function banUser(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'reason' => 'nullable|string|max:1000',
        ]);

        $user->update([
            'is_banned' => true,
            'ban_reason' => $data['reason'] ?? null,
            'banned_at' => Carbon::now(),
            'banned_by' => $request->user()->id,
            'is_suspended' => false,
            'suspend_reason' => null,
            'suspended_at' => null,
            'suspended_until' => null,
            'suspended_by' => null,
        ]);

        $user->tokens()->delete();

        return response()->json([
            'id' => $user->id,
            'is_banned' => true,
            'banned_at' => $user->fresh()->banned_at,
        ]);
    }

    public function unbanUser(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        $user->update([
            'is_banned' => false,
            'ban_reason' => null,
            'banned_at' => null,
            'banned_by' => null,
        ]);

        return response()->json([
            'id' => $user->id,
            'is_banned' => false,
        ]);
    }

    public function suspendUser(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'days' => 'required|integer|min:1|max:365',
            'reason' => 'nullable|string|max:1000',
        ]);

        $user->update([
            'is_suspended' => true,
            'suspend_reason' => $data['reason'] ?? null,
            'suspended_at' => Carbon::now(),
            'suspended_until' => Carbon::now()->addDays($data['days']),
            'suspended_by' => $request->user()->id,
        ]);

        $user->tokens()->delete();

        return response()->json([
            'id' => $user->id,
            'is_suspended' => true,
            'suspended_until' => $user->fresh()->suspended_until,
        ]);
    }

    public function unsuspendUser(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        $user->update([
            'is_suspended' => false,
            'suspend_reason' => null,
            'suspended_at' => null,
            'suspended_until' => null,
            'suspended_by' => null,
        ]);

        return response()->json([
            'id' => $user->id,
            'is_suspended' => false,
        ]);
    }

    public function destroyUser(Request $request, User $user)
    {
        $this->ensureAdmin($request);

        if ($user->role === 'admin') {
            return response()->json(['message' => 'Admin hesabı silinemez.'], 422);
        }

        try {
            $this->publishAbly(
                "user:{$user->id}",
                'account.deleted',
                [
                    'user_id' => $user->id,
                    'deleted_by' => $request->user()->id,
                    'message' => 'Yonetici tarafindan silindiniz.',
                ]
            );
            $user->tokens()->delete();
            $user->forceDelete();
        } catch (\Illuminate\Database\QueryException $e) {
            return response()->json([
                'message' => 'Bu kullanıcıya bağlı kayıtlar var. Önce bağlı verileri temizleyin.',
                'error' => $e->getMessage(),
            ], 422);
        }

        return response()->json(['message' => 'Kullanıcı kalıcı olarak silindi.']);
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) return;

        try {
            Http::timeout(5)
                ->withBasicAuth(...explode(':', $key, 2))
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => $name,
                    'data' => $data,
                ]);
        } catch (\Throwable $e) {
            Log::warning('Ably publish (admin user): ' . $e->getMessage());
        }
    }

    private function sendApprovalNotification(User $user): void
    {
        $title = 'Onaylandınız';
        $body = 'Öğrenci hesabınız onaylandı. Masa yöneticisi olma eğitimini bitirirseniz sohbet odası açabilirsiniz.';

        UserNotification::create([
            'user_id' => $user->id,
            'title' => $title,
            'body' => $body,
            'data' => [
                'type' => 'student_approved',
            ],
            'is_read' => false,
        ]);

        if ($user->phone) {
            try {
                $this->netgsmSmsService->sendMessage(
                    (string) $user->phone,
                    'Öğrenci hesabınız onaylandı. Masa yöneticisi olma eğitimini bitirirseniz sohbet odası açabilirsiniz.'
                );
            } catch (\Throwable $exception) {
                // SMS hatası onay akışını durdurmasın.
            }
        }
    }
}
