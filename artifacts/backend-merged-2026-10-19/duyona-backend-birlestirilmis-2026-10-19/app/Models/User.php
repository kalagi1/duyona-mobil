<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\SoftDeletes;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasFactory, Notifiable , HasApiTokens, SoftDeletes;

    /**
     * Seans ücreti hangi yoldan değişirse değişsin (profil, admin, vb.) fiyat geçmişine kayıt düşer.
     */
    protected static function booted(): void
    {
        static::updated(function (User $user) {
            if (! $user->wasChanged('session_price')) {
                return;
            }

            try {
                SessionPriceHistory::create([
                    'user_id' => $user->id,
                    'old_price' => $user->getOriginal('session_price'),
                    'new_price' => $user->session_price,
                    'changed_by' => optional(request()->user())->id,
                    'source' => 'update',
                ]);
            } catch (\Throwable $e) {
                // Geçmiş kaydı başarısız olsa bile profil güncellemesi bozulmasın
                report($e);
            }
        });
    }

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'username',
        'email',
        'email_verified_at',
        'password',
        'phone',
        'gender',
        'birth_date',
        'city',
        'bio',
        'profile_image',
        'cover_image',
        'identity_image',
        'criminal_record',
        'tax_number',
        'role',
        'work_start',
        'work_end',
        'available_weekdays',
        'working_hours_schedule',
        'avatar_url',
        'auth_provider',
        'google_id',
        'intro_video_path',
        'rating_count',
        'rating_avg',
        'is_private_account',
        'can_create_room',
        'is_room_manager_candidate',
        'applied_room_manager',
        'title',
        'session_price',
        'experience_years',
        'iban',
        'iban_name',
        'iban_bank',
        'room_manager_document_path',
        'room_manager_application_note',
        'room_manager_rejected_at',
        'room_manager_rejection_reason',
        'is_psychologist_approved',
        'psychologist_approved_at',
        'is_premium',
        'premium_until',
        'is_banned',
        'ban_reason',
        'banned_at',
        'banned_by',
        'is_suspended',
        'suspend_reason',
        'suspended_at',
        'suspended_until',
        'suspended_by',
    ];

    public function lessonCompletions()
    {
        return $this->hasMany(LessonCompletion::class);
    }

    public function certificates()
    {
        return $this->hasMany(Certificate::class);
    }

    public function videoCompletions()
    {
        return $this->hasMany(VideoCompletion::class);
    }

    public function videoProgress()
    {
        return $this->hasMany(VideoProgress::class);
    }

    public function serviceAreas()
    {
        return $this->belongsToMany(ServiceArea::class, 'psychologist_service_area')
            ->select('service_areas.id as id', 'service_areas.title as title');
    }

    public function followers()
    {
        return $this->hasMany(UserFollow::class, 'followed_id');
    }

    public function following()
    {
        return $this->hasMany(UserFollow::class, 'follower_id');
    }

    public function moodEntries()
    {
        return $this->hasMany(UserMoodEntry::class);
    }

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'birth_date' => 'date',
            'password' => 'hashed',
            'rating_count' => 'integer',
            'rating_avg' => 'float',
            'available_weekdays' => 'array',
            'working_hours_schedule' => 'array',
            'is_private_account' => 'boolean',
            'can_create_room' => 'boolean',
            'is_room_manager_candidate' => 'boolean',
            'room_manager_application_note' => 'array',
            'is_psychologist_approved' => 'boolean',
            'psychologist_approved_at' => 'datetime',
            'is_premium' => 'boolean',
            'premium_until' => 'datetime',
            'is_banned' => 'boolean',
            'banned_at' => 'datetime',
            'is_suspended' => 'boolean',
            'suspended_at' => 'datetime',
            'suspended_until' => 'datetime',
        ];
    }

    /**
     * Psikoloğun o gün için çalıştığı saatler (0-23). Günlük takvim (working_hours_schedule)
     * varsa onu, yoksa genel work_start/work_end aralığını kullanır.
     */
    public function workingHoursForDate(string $date): array
    {
        $weekday = \Illuminate\Support\Carbon::parse($date)->dayOfWeekIso;
        $days = collect($this->available_weekdays ?? [1, 2, 3, 4, 5, 6, 7])->map(fn ($d) => (int) $d)->all();
        if (!in_array($weekday, $days, true)) {
            return [];
        }

        $keys = [1 => ['Pzt'], 2 => ['Sal'], 3 => ['Car', 'Çar'], 4 => ['Per'], 5 => ['Cum'], 6 => ['Cmt'], 7 => ['Paz']];
        $schedule = is_array($this->working_hours_schedule) ? $this->working_hours_schedule : [];
        foreach ($keys[$weekday] as $key) {
            $day = $schedule[$key] ?? null;
            if (!is_array($day)) {
                continue;
            }
            if (!empty($day['saatler']) && is_array($day['saatler'])) {
                return collect($day['saatler'])->map(fn ($h) => (int) $h)->filter(fn ($h) => $h >= 0 && $h <= 23)->unique()->sort()->values()->all();
            }
            if (!empty($day['aktif']) && !empty($day['bas']) && !empty($day['bit'])) {
                $bas = (int) explode(':', $day['bas'])[0];
                $bit = (int) explode(':', $day['bit'])[0];
                if ($bit > $bas) {
                    return range($bas, $bit - 1);
                }
            }
        }

        $start = $this->work_start ?? 9;
        $end = $this->work_end ?? 18;
        return $end > $start ? range($start, $end - 1) : [];
    }
}
