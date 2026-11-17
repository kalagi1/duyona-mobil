<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AllowedDepartment;
use App\Models\Appointment;
use App\Models\PaytrPaymentSession;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use App\Models\CalendarSlot;
use App\Models\User;
use App\Models\UserCertificate;
use App\Models\UserAward;
use App\Models\UserEducation;
use App\Models\UserMembership;
use App\Services\ExpoPushService;
use App\Services\NetgsmSmsService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;

class PsychologistController extends Controller
{
    public function __construct(
        private readonly ExpoPushService $expoPushService,
        private readonly NetgsmSmsService $netgsmSmsService,
    ) {
    }

    private function extractBlockedTimeRanges(?array $schedule): array
    {
        $ranges = $schedule['__blocked_ranges'] ?? $schedule['blocked_ranges'] ?? $schedule['blocked_time_ranges'] ?? [];

        return collect(is_array($ranges) ? $ranges : [])
            ->map(function ($item, $index) {
                $dayKey = trim((string) ($item['dayKey'] ?? $item['day'] ?? ''));
                $startHour = (int) ($item['startHour'] ?? -1);
                $endHour = (int) ($item['endHour'] ?? -1);

                if ($dayKey === '' || $startHour < 0 || $startHour > 23 || $endHour < 1 || $endHour > 24 || $endHour <= $startHour) {
                    return null;
                }

                return [
                    'id' => (string) ($item['id'] ?? ($dayKey . '-' . $startHour . '-' . $endHour . '-' . $index)),
                    'dayKey' => $dayKey,
                    'startHour' => $startHour,
                    'endHour' => $endHour,
                    'note' => trim((string) ($item['note'] ?? '')),
                ];
            })
            ->filter()
            ->values()
            ->all();
    }

    private function isWorkingDay(User $psychologist, string $date): bool
    {
        $availableWeekdays = collect($psychologist->available_weekdays ?? [1, 2, 3, 4, 5, 6, 7])
            ->map(fn ($day) => (int) $day)
            ->all();

        $weekday = Carbon::parse($date)->dayOfWeekIso;

        return in_array($weekday, $availableWeekdays, true);
    }

    public function index(Request $request)
    {
        $data = $request->validate([
            'q' => 'nullable|string|max:255',
            'intro' => 'nullable|boolean',
            'min_rating' => 'nullable|integer|min:1|max:5',
            'max_price' => 'nullable|numeric|min:0',
            'service_area_ids' => 'nullable|array',
            'service_area_ids.*' => 'integer|exists:service_areas,id',
        ]);

        $query = User::query()
            ->where('role', 'psychologist')
            ->where('is_psychologist_approved', true);

        if (!empty($data['q'])) {
            $term = trim($data['q']);
            $query->where(function ($builder) use ($term) {
                $builder
                    ->where('name', 'like', '%' . $term . '%')
                    ->orWhere('username', 'like', '%' . $term . '%')
                    ->orWhere('bio', 'like', '%' . $term . '%')
                    ->orWhereHas('serviceAreas', function ($serviceAreaQuery) use ($term) {
                        $serviceAreaQuery->where('service_areas.title', 'like', '%' . $term . '%');
                    });
            });
        }

        if (($data['intro'] ?? false) === true) {
            $query->whereNotNull('intro_video_path');
        }

        if (!empty($data['min_rating'])) {
            $query->where('rating_avg', '>=', (float) $data['min_rating']);
        }

        $priceColumn = collect(['session_price', 'appointment_fee', 'session_fee', 'price'])
            ->first(fn ($column) => Schema::hasColumn('users', $column));

        if (!empty($data['max_price'])) {
            if ($priceColumn) {
                $query->where(function ($builder) use ($priceColumn, $data) {
                    $builder
                        ->whereNull($priceColumn)
                        ->orWhere($priceColumn, 0)
                        ->orWhere($priceColumn, '<=', (float) $data['max_price']);
                });
            } elseif ((float) $data['max_price'] < User::DEFAULT_SESSION_PRICE) {
                return response()->json([]);
            }
        }

        if (!empty($data['service_area_ids'])) {
            $serviceAreaIds = array_values(array_unique($data['service_area_ids']));
            $query->whereHas('serviceAreas', function ($serviceAreaQuery) use ($serviceAreaIds) {
                $serviceAreaQuery->whereIn('service_areas.id', $serviceAreaIds);
            });
        }

        $psychologists = $query
            ->select(
                'id',
                'name',
                'username',
                'bio',
                'profile_image',
                'avatar_url',
                'work_start',
                'work_end',
                'available_weekdays',
                'working_hours_schedule',
                'session_price',
                'intro_video_path',
                'rating_avg',
                'rating_count'
            )
            ->when($priceColumn, fn ($builder) => $builder->addSelect($priceColumn))
            ->orderByDesc('rating_avg')
            ->orderBy('name')
            ->get()
            ->map(function ($user) use ($priceColumn) {
                $areas = $user->serviceAreas()
                    ->select('service_areas.id as id', 'service_areas.title as title', 'service_areas.icon as icon')
                    ->get();

                $sessionFee = $priceColumn ? User::effectiveSessionPrice($user->{$priceColumn}) : (float) User::DEFAULT_SESSION_PRICE;

                return [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'bio' => $user->bio,
                    'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
                    'avatar_url' => $user->avatar_url ? 'storage/' . $user->avatar_url : null,
                    'work_start' => $user->work_start ?? 9,
                    'work_end' => $user->work_end ?? 18,
                    'available_weekdays' => $user->available_weekdays ?? [1, 2, 3, 4, 5],
                    'working_hours_schedule' => $user->working_hours_schedule,
                    'blocked_time_ranges' => $this->extractBlockedTimeRanges($user->working_hours_schedule),
                    'session_price' => $sessionFee,
                    'rating' => round((float) ($user->rating_avg ?? 0), 1),
                    'review_count' => (int) ($user->rating_count ?? 0),
                    'avg_rating' => round((float) ($user->rating_avg ?? 0), 1),
                    'has_intro_session' => !empty($user->intro_video_path),
                    'session_fee' => $sessionFee,
                    'appointment_fee' => $sessionFee,
                    'price' => $sessionFee,
                    'service_areas' => $areas,
                ];
            })
            ->values();

        return response()->json($psychologists);
    }

    public function show(User $psychologist)
    {
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }
        if (!(bool) $psychologist->is_psychologist_approved) {
            return response()->json(['message' => 'Psikolog henüz onaylanmadı.'], 404);
        }

        $educations = UserEducation::where('user_id', $psychologist->id)
            ->where('is_approved', true)
            // Kayıtta başvuru belgesini saklamak için açılan yapay kayıt danışana gösterilmez
            ->where('school', '!=', 'Başvuru Belgesi')
            ->orderByDesc('end_year')
            ->orderByDesc('start_year')
            ->get([
                'id',
                'school',
                'degree',
                'field',
                'start_year',
                'end_year',
                'is_continue',
            ]);

        $certificates = UserCertificate::where('user_id', $psychologist->id)
            ->where('is_approved', true)
            ->latest()
            ->get([
                'id',
                'title',
                'organization',
                'year',
                'is_approved',
            ]);

        $priceColumn = collect(['session_price', 'appointment_fee', 'session_fee', 'price'])
            ->first(fn ($column) => Schema::hasColumn('users', $column));

        $ratingStats = Appointment::query()
            ->where('user_id', $psychologist->id)
            ->whereNotNull('rating')
            ->selectRaw('AVG(rating) as avg_rating, COUNT(*) as rating_count')
            ->first();

        $successfulSessions = Appointment::query()
            ->where('user_id', $psychologist->id)
            ->whereNotNull('completed_by_client_confirmed_at')
            ->count();

        return response()->json([
            'id' => $psychologist->id,
            'name' => $psychologist->name,
            'username' => $psychologist->username,
            'has_premium_badge' => (bool) $psychologist->is_premium,
            'bio' => $psychologist->bio,
            'title' => $psychologist->title,
            'experience_years' => $psychologist->experience_years,
            'profile_image' => $psychologist->profile_image ? 'storage/' . $psychologist->profile_image : null,
            'cover_image' => $psychologist->cover_image ? 'storage/' . $psychologist->cover_image : null,
            'avatar_url' => $psychologist->avatar_url ? 'storage/' . $psychologist->avatar_url : null,
            'intro_video' => $psychologist->intro_video_path ? 'storage/' . $psychologist->intro_video_path : null,
            'work_start' => $psychologist->work_start ?? 9,
            'work_end' => $psychologist->work_end ?? 18,
            'available_weekdays' => $psychologist->available_weekdays ?? [1, 2, 3, 4, 5],
            'working_hours_schedule' => $psychologist->working_hours_schedule,
            'blocked_time_ranges' => $this->extractBlockedTimeRanges($psychologist->working_hours_schedule),
            'session_price' => $priceColumn ? User::effectiveSessionPrice($psychologist->{$priceColumn}) : (float) User::DEFAULT_SESSION_PRICE,
            'rating' => round((float) ($ratingStats->avg_rating ?? $psychologist->rating_avg ?? 0), 1),
            'review_count' => (int) ($ratingStats->rating_count ?? $psychologist->rating_count ?? 0),
            'completed_sessions' => $successfulSessions,
            'session_fee' => $priceColumn ? User::effectiveSessionPrice($psychologist->{$priceColumn}) : (float) User::DEFAULT_SESSION_PRICE,
            'appointment_fee' => $priceColumn ? User::effectiveSessionPrice($psychologist->{$priceColumn}) : (float) User::DEFAULT_SESSION_PRICE,
            'price' => $priceColumn ? User::effectiveSessionPrice($psychologist->{$priceColumn}) : (float) User::DEFAULT_SESSION_PRICE,
            'service_areas' => $psychologist->serviceAreas()->select('service_areas.id as id', 'service_areas.title as title', 'service_areas.icon as icon')->get(),
            'educations' => $educations,
            'certificates' => $certificates,
            'memberships' => UserMembership::where('user_id', $psychologist->id)->ordered()->get()->map->toApi()->values(),
            'awards' => UserAward::where('user_id', $psychologist->id)->ordered()->get()->map->toApi()->values(),
        ]);
    }

    public function reviews(User $psychologist)
    {
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }
        if (!(bool) $psychologist->is_psychologist_approved) {
            return response()->json(['message' => 'Psikolog henüz onaylanmadı.'], 422);
        }

        $reviews = Appointment::query()
            ->with(['client:id,name,profile_image,avatar_url'])
            ->where('user_id', $psychologist->id)
            ->whereNotNull('rating')
            ->orderByDesc(DB::raw('COALESCE(completed_by_client_at, updated_at)'))
            ->get()
            ->map(function ($appointment) {
                $client = $appointment->client;
                return [
                    'id' => $appointment->id,
                    'rating' => (int) $appointment->rating,
                    'note' => $appointment->rating_note,
                    'tags' => $appointment->rating_tags ?? [],
                    'anonymous' => (bool) $appointment->rating_anonymous,
                    'created_at' => optional($appointment->completed_by_client_at ?? $appointment->updated_at)?->toISOString(),
                    'user' => [
                        'name' => $appointment->rating_anonymous ? 'Anonim' : ($client?->name ?? 'Kullanıcı'),
                        'profile_image' => $appointment->rating_anonymous ? null : ($client?->profile_image ? 'storage/' . $client->profile_image : null),
                        'avatar_url' => $appointment->rating_anonymous ? null : ($client?->avatar_url ? 'storage/' . $client->avatar_url : null),
                    ],
                ];
            })
            ->values();

        return response()->json($reviews);
    }

    public function slots(Request $request, User $psychologist)
    {
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }

        $data = $request->validate([
            'start' => 'required|date',
            'end' => 'required|date',
        ]);

        $start = Carbon::parse($data['start'])->startOfDay();
        $end = Carbon::parse($data['end'])->endOfDay();

        $slots = CalendarSlot::where('user_id', $psychologist->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->get()
            ->mapWithKeys(function ($slot) {
                $key = $slot->date->format('Y-m-d') . ':' . $slot->hour;
                return [$key => $slot];
            });

        // İptal edilen randevular saati dolu göstermesin.
        $appointments = Appointment::where('user_id', $psychologist->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->where(function ($q) {
                $q->whereNull('status')->orWhere('status', '!=', 'cancelled');
            })
            ->get()
            ->mapWithKeys(function ($appointment) {
                $hour = (int) substr($appointment->start_time ?? '00:00', 0, 2);
                $key = $appointment->date . ':' . $hour;
                return [$key => $appointment];
            });

        $pendingPayments = PaytrPaymentSession::query()
            ->where('psychologist_id', $psychologist->id)
            ->whereBetween('date', [$start->toDateString(), $end->toDateString()])
            ->where('status', 'pending')
            ->where(function ($query) {
                $query->whereNull('expires_at')->orWhere('expires_at', '>', now());
            })
            ->get()
            ->mapWithKeys(function ($payment) {
                $key = $payment->date . ':' . $payment->hour;
                return [$key => $payment];
            });

                $result = [];
        $cursor = $start->copy();
        while ($cursor->lte($end)) {
            $date = $cursor->toDateString();
            $isWorkingDay = $this->isWorkingDay($psychologist, $date);
            $dayHours = $psychologist->workingHoursForDate($date);
            foreach ($dayHours as $hour) {
                $key = $date . ':' . $hour;
                $slot = $slots->get($key);
                $appointment = $appointments->get($key);
                $pendingPayment = $pendingPayments->get($key);
                $status = $isWorkingDay ? 'available' : 'off';
                $clientName = null;
                $note = null;
                if ($isWorkingDay && $slot) {
                    $status = $slot->status;
                    $clientName = $slot->client_name;
                    $note = $slot->note;
                }
                if ($isWorkingDay && $appointment) {
                    $status = match ((int) $appointment->appointment_type) {
                        2 => 'busy',
                        3 => 'unavailable',
                        4 => 'off',
                        default => 'busy',
                    };
                    $clientName = $appointment->appointment_username ?? $clientName;
                    $note = $appointment->note ?? $note;
                } elseif ($isWorkingDay && $pendingPayment) {
                    $status = 'busy';
                    $clientName = 'Odeme islemi devam ediyor';
                    $note = $pendingPayment->service_area_title ?: 'Rezervasyon bekleniyor';
                }
                $result[] = [
                    'date' => $date,
                    'hour' => $hour,
                    'status' => $status,
                    'client_name' => $clientName,
                    'note' => $note,
                ];
            }
            $cursor->addDay();
        }

        return response()->json($result);
    }

    public function book(Request $request, User $psychologist)
    {
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }
        if (!(bool) $psychologist->is_psychologist_approved) {
            return response()->json(['message' => 'Psikolog henüz admin onayında.'], 422);
        }

        $data = $request->validate([
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
            'note' => 'nullable|string',
        ]);

        if (!in_array((int) $data['hour'], $psychologist->workingHoursForDate($data['date']), true)) {
            return response()->json(['message' => 'Seçilen saat çalışma saatleri dışında.'], 422);
        }

        $requestedDateTime = Carbon::parse($data['date'] . ' ' . sprintf('%02d:00:00', $data['hour']));
        if ($requestedDateTime->lt(Carbon::now())) {
            return response()->json(['message' => 'Geçmiş bir saate randevu alınamaz.'], 422);
        }

        if (!$this->isWorkingDay($psychologist, $data['date'])) {
            return response()->json(['message' => 'Seçilen gün çalışma günleri arasında değil.'], 422);
        }

        $existing = CalendarSlot::where('user_id', $psychologist->id)
            ->where('date', $data['date'])
            ->where('hour', $data['hour'])
            ->first();

        if ($existing && $existing->status !== 'available') {
            return response()->json(['message' => 'Bu saat dolu.'], 422);
        }

        CalendarSlot::updateOrCreate(
            [
                'user_id' => $psychologist->id,
                'date' => $data['date'],
                'hour' => $data['hour'],
            ],
            [
                'status' => 'busy',
                'client_name' => $request->user()->name,
                'note' => $data['note'] ?? null,
            ]
        );

        $appointment = Appointment::create([
            'user_id' => $psychologist->id,
            'client_user_id' => $request->user()->id,
            'appointment_type' => 2,
            'appointment_username' => $request->user()->name,
            'date' => $data['date'],
            'start_time' => sprintf('%02d:00', $data['hour']),
            'appointment_time' => 50,
        ]);

        $dayDateText = Carbon::parse($appointment->date)->translatedFormat('l, d F Y');
        $timeText = (string) $appointment->start_time;
        $clientName = (string) ($request->user()->name ?: 'Danışan');

        $this->expoPushService->createNotification(
            (int) $psychologist->id,
            'Yeni randevunuz var',
            "{$clientName} adlı danışan {$dayDateText} günü saat {$timeText} için randevu oluşturdu.",
            [
                'type' => 'appointment_created',
                'appointment_id' => (int) $appointment->id,
                'client_user_id' => (int) $request->user()->id,
                'recipient_role' => 'psychologist',
            ],
            true,
            ['channelId' => 'reminders']
        );

        try {
            if ($psychologist->phone) {
                $smsMessage = "Duyona: {$clientName} adlı danışan {$dayDateText} günü saat {$timeText} için sizden randevu aldı.";
                $this->netgsmSmsService->sendMessage((string) $psychologist->phone, $smsMessage);
            }
        } catch (\Throwable $exception) {
            // SMS hatası randevu oluşturmayı bozmasın.
        }

        return response()->json(['message' => 'Randevu oluşturuldu.']);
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
}
