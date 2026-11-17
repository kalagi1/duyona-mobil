<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AllowedDepartment;
use App\Models\Appointment;
use App\Models\Certificate;
use App\Models\Post;
use App\Models\User;
use App\Models\UserEducation;
use App\Models\UserFollow;
use Illuminate\Support\Arr;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class ProfileController extends Controller
{
    private const DEFAULT_AVAILABLE_WEEKDAYS = [1, 2, 3, 4, 5, 6, 7];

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

    public function show(Request $request)
    {
        $user = $request->user();
        $isVerified = $this->isVerifiedPsychologist($user->id);
        $completedSessions = 0;
        $reviewCount = (int) ($user->rating_count ?? 0);

        if ($user->role === 'psychologist') {
            $completedSessions = Appointment::query()
                ->where('user_id', $user->id)
                ->whereNotNull('completed_by_client_confirmed_at')
                ->count();

            $reviewCount = Appointment::query()
                ->where('user_id', $user->id)
                ->whereNotNull('rating')
                ->count();
        }

        $educationTotal = UserEducation::where('user_id', $user->id)->count();
        $educationPending = UserEducation::where('user_id', $user->id)
            ->where('is_approved', false)
            ->count();
        $educationAllApproved = $educationTotal > 0 && $educationPending === 0;
        $hasCompletedRoomTraining = Certificate::query()
            ->where('user_id', $user->id)
            ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
            ->exists();
        $effectiveRoomCreatePermission = (bool) ($user->can_create_room
            || ($user->role === 'psychologist' && (bool) $user->is_psychologist_approved && $hasCompletedRoomTraining)
            || ((bool) $user->is_room_manager_candidate && $hasCompletedRoomTraining));

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'full_name' => $user->name,
            'username' => $user->username,
            'role' => $user->role,
            'bio' => $user->bio,
            'email' => $user->email,
            'phone' => $user->phone,
            'gender' => $user->gender,
            'birth_date' => $user->birth_date,
            'city' => $user->city,
            'work_start' => $user->work_start ?? 9,
            'work_end' => $user->work_end ?? 18,
            'available_weekdays' => $this->normalizeAvailableWeekdays($user->available_weekdays),
            'avatar_url' => $user->avatar_url,
            'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
            'cover_image' => $user->cover_image ? 'storage/' . $user->cover_image : null,
            'identity_image' => $user->identity_image ? 'storage/' . $user->identity_image : null,
            'criminal_record' => $user->criminal_record ? 'storage/' . $user->criminal_record : null,
            'intro_video' => $user->intro_video_path ? 'storage/' . $user->intro_video_path : null,
            'is_private_account' => (bool) $user->is_private_account,
            'is_premium' => (bool) $user->is_premium && (!$user->premium_until || $user->premium_until->isFuture()),
            'has_premium_badge' => (bool) $user->is_premium,
            'premium_until' => optional($user->premium_until)?->toISOString(),
            'is_own_profile' => true,
            'follow_status' => 'self',
            'can_view_posts' => true,
            'stats' => [
                'posts' => Post::where('user_id', $user->id)->count(),
                'followers' => UserFollow::where('followed_id', $user->id)->where('status', 'accepted')->count(),
                'following' => UserFollow::where('follower_id', $user->id)->where('status', 'accepted')->count(),
            ],
            'verified' => $isVerified,
            'is_psychologist_approved' => (bool) $user->is_psychologist_approved,
            'education_all_approved' => $educationAllApproved,
            'title' => $user->title,
            'session_price' => $user->session_price,
            'session_fee' => $user->session_price,
            'appointment_fee' => $user->session_price,
            'price' => $user->session_price,
            'experience_years' => $user->experience_years,
            'iban' => $user->iban,
            'iban_name' => $user->iban_name,
            'iban_bank' => $user->iban_bank,
            'working_hours_schedule' => $user->working_hours_schedule,
            'blocked_time_ranges' => $this->extractBlockedTimeRanges($user->working_hours_schedule),
            'is_room_manager_candidate' => (bool) $user->is_room_manager_candidate,
            'applied_room_manager' => (bool) $user->applied_room_manager,
            'room_manager_rejected_at' => $user->room_manager_rejected_at,
            'room_manager_rejection_reason' => $user->room_manager_rejection_reason,
            'can_create_room' => $effectiveRoomCreatePermission,
            'rating_avg' => (float) ($user->rating_avg ?? 0),
            'rating_count' => $reviewCount,
            'review_count' => $reviewCount,
            'completed_sessions' => $completedSessions,
            'service_areas' => $user->serviceAreas()->select('service_areas.id as id', 'service_areas.title as title')->get(),
        ]);
    }

    public function applyRoomManager(Request $request)
    {
        $user = $request->user();

        if ($user->applied_room_manager && !$user->room_manager_rejected_at) {
            return response()->json(['message' => 'Başvurunuz zaten mevcut.'], 422);
        }

        $data = $request->validate([
            'motivasyon' => 'required|string|max:2000',
            'deneyim' => 'required|string|max:2000',
            'uygunluk' => 'required|string|max:500',
        ]);

        $user->update([
            'applied_room_manager' => true,
            'room_manager_application_note' => $data,
            'room_manager_rejected_at' => null,
            'room_manager_rejection_reason' => null,
        ]);

        return response()->json([
            'message' => 'Başvurunuz alındı. Admin onayı bekleniyor.',
            'applied_room_manager' => true,
        ]);
    }

    public function update(Request $request)
    {
        if ($request->filled('email') && strtolower(trim($request->email)) !== strtolower((string) $request->user()->email)) {
            return response()->json(['message' => 'E-posta değişikliği için kayıtlı adresine gönderilen kodla doğrulama yap.'], 422);
        }
        $user = $request->user();
        // A privacy toggle must not depend on education/media tables or clear
        // unrelated profile fields through the general profile editor.
        if (array_keys($request->except('_method')) === ['is_private_account']) {
            $data = $request->validate(['is_private_account' => 'required|boolean']);
            $user->update(['is_private_account' => (bool) $data['is_private_account']]);
            $user->refresh();

            return response()->json([
                'id' => $user->id,
                'is_private_account' => (bool) $user->is_private_account,
            ]);
        }
        $isPsychologist = $user->role === 'psychologist';
        $request->merge([
            'name' => $this->emptyToNull($request->input('name')),
            'full_name' => $this->emptyToNull($request->input('full_name')),
            'username' => $this->emptyToNull($request->input('username')),
            'bio' => $this->emptyToNull($request->input('bio')),
            'email' => $this->emptyToNull($request->input('email')),
            'phone' => $this->emptyToNull($request->input('phone')),
            'gender' => $this->emptyToNull($request->input('gender')),
            'birth_date' => $this->emptyToNull($request->input('birth_date')),
            'city' => $this->emptyToNull($request->input('city')),
        ]);
        $educationTotal = UserEducation::where('user_id', $user->id)->count();
        $educationPending = UserEducation::where('user_id', $user->id)
            ->where('is_approved', false)
            ->count();
        $educationAllApproved = $educationTotal > 0 && $educationPending === 0;
        // Multipart calismayan sunucularda istemci "<alan>_base64" gonderir.
        foreach ([
            'avatar', 'profile_image', 'cover_image',
            'identity_image', 'criminal_record', 'intro_video',
        ] as $mediaField) {
            if (!$request->hasFile($mediaField)) {
                $b64 = \App\Support\Base64Media::toUploadedFile(
                    $request->input($mediaField . '_base64'),
                    $mediaField
                );
                if ($b64) {
                    $request->files->set($mediaField, $b64);
                }
            }
        }

        $data = $request->validate([
            'name' => 'nullable|string|max:255',
            'full_name' => 'nullable|string|max:255',
            'username' => 'nullable|string|max:255|unique:users,username,' . $user->id,
            'bio' => 'nullable|string',
            'email' => 'nullable|email|unique:users,email,' . $user->id,
            'phone' => 'nullable|string|max:30',
            'title' => 'nullable|string|max:120',
            'session_price' => 'nullable|integer|min:0|max:100000',
            'experience_years' => 'nullable|integer|min:0|max:80',
            'iban' => 'nullable|string|max:50',
            'iban_name' => 'nullable|string|max:255',
            'iban_bank' => 'nullable|string|max:100',
            'gender' => 'nullable|string|max:20',
            'birth_date' => 'nullable|date',
            'city' => 'nullable|string|max:120',
            'avatar' => 'nullable|file|mimes:jpg,jpeg,png,webp,heic,heif|max:5120',
            'profile_image' => 'nullable|file|mimes:jpg,jpeg,png,webp,heic,heif|max:5120',
            'cover_image' => 'nullable|file|mimes:jpg,jpeg,png,webp,heic,heif|max:10240',
            'remove_profile_image' => 'nullable|boolean',
            'remove_cover_image' => 'nullable|boolean',
            'work_start' => [$isPsychologist ? 'nullable' : 'prohibited', 'integer', 'min:0', 'max:23'],
            'work_end' => [$isPsychologist ? 'nullable' : 'prohibited', 'integer', 'min:1', 'max:24'],
            'available_weekdays' => [$isPsychologist ? 'nullable' : 'prohibited', 'array'],
            'available_weekdays.*' => [$isPsychologist ? 'nullable' : 'prohibited', 'integer', 'between:1,7'],
            'identity_image' => [$isPsychologist ? 'nullable' : 'prohibited', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
            'criminal_record' => [$isPsychologist ? 'nullable' : 'prohibited', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'intro_video' => [
                $isPsychologist ? 'nullable' : 'prohibited',
                'file',
                'mimes:mp4,mov,webm',
                'max:102400',
            ],
            'remove_identity_image' => $isPsychologist ? 'nullable|boolean' : 'prohibited',
            'remove_criminal_record' => $isPsychologist ? 'nullable|boolean' : 'prohibited',
            'is_private_account' => 'nullable|boolean',
            'service_area_ids' => $isPsychologist ? 'nullable|array' : 'prohibited',
            'service_area_ids.*' => $isPsychologist ? 'integer|exists:service_areas,id' : 'prohibited',
        ]);

        $workStart = $isPsychologist
            ? (array_key_exists('work_start', $data) ? $data['work_start'] : $user->work_start)
            : $user->work_start;
        $workEnd = $isPsychologist
            ? (array_key_exists('work_end', $data) ? $data['work_end'] : $user->work_end)
            : $user->work_end;
        $availableWeekdays = $isPsychologist
            ? (array_key_exists('available_weekdays', $data)
                ? $this->normalizeAvailableWeekdays($data['available_weekdays'])
                : $this->normalizeAvailableWeekdays($user->available_weekdays))
            : $this->normalizeAvailableWeekdays($user->available_weekdays);
        if ($isPsychologist && $workStart !== null && $workEnd !== null && $workEnd <= $workStart) {
            return response()->json(['message' => 'Çalışma bitiş saati başlangıçtan büyük olmalı.'], 422);
        }
        if ($isPsychologist && count($availableWeekdays) === 0) {
            return response()->json(['message' => 'En az bir çalışma günü seçmelisiniz.'], 422);
        }

        $removeProfileImage = (bool) ($data['remove_profile_image'] ?? false);
        $removeCoverImage = (bool) ($data['remove_cover_image'] ?? false);
        $removeIdentityImage = $isPsychologist && (bool) ($data['remove_identity_image'] ?? false);
        $removeCriminalRecord = $isPsychologist && (bool) ($data['remove_criminal_record'] ?? false);

        $avatarPath = $user->avatar_url;
        if ($removeProfileImage) {
            $this->deleteStoredFile($user->profile_image);
            $this->deleteStoredFile($user->avatar_url);
            $avatarPath = null;
        }
        if ($request->hasFile('avatar')) {
            $this->deleteStoredFile($user->avatar_url);
            $avatarPath = $request->file('avatar')->store('avatars', 'public');
        }

        $profileImagePath = $user->profile_image;
        if ($removeProfileImage) {
            $profileImagePath = null;
        }
        if ($request->hasFile('profile_image')) {
            $this->deleteStoredFile($user->profile_image);
            $profileImagePath = $request->file('profile_image')->store('profiles', 'public');
            if (!$request->hasFile('avatar')) {
                $avatarPath = $profileImagePath;
            }
        }

        $coverImagePath = $user->cover_image;
        if ($removeCoverImage) {
            $this->deleteStoredFile($user->cover_image);
            $coverImagePath = null;
        }
        if ($request->hasFile('cover_image')) {
            $this->deleteStoredFile($user->cover_image);
            $coverImagePath = $request->file('cover_image')->store('profile-covers', 'public');
        }

        $identityImagePath = $user->identity_image;
        if ($isPsychologist) {
            if ($removeIdentityImage) {
                $this->deleteStoredFile($user->identity_image);
                $identityImagePath = null;
            }
            if ($request->hasFile('identity_image')) {
                $this->deleteStoredFile($user->identity_image);
                $identityImagePath = $request->file('identity_image')->store('identity', 'public');
            }
        }

        $criminalRecordPath = $user->criminal_record;
        if ($isPsychologist) {
            if ($removeCriminalRecord) {
                $this->deleteStoredFile($user->criminal_record);
                $criminalRecordPath = null;
            }
            if ($request->hasFile('criminal_record')) {
                $this->deleteStoredFile($user->criminal_record);
                $criminalRecordPath = $request->file('criminal_record')->store('records', 'public');
            }
        }

        $introVideoPath = $user->intro_video_path;
        if ($isPsychologist && $request->hasFile('intro_video')) {
            if ($introVideoPath) {
                Storage::disk('public')->delete($introVideoPath);
            }
            $introVideoPath = $request->file('intro_video')->store('intro-videos', 'public');
        }

        $user->update([
            'name' => $data['full_name'] ?? $data['name'] ?? $user->name,
            'username' => $data['username'] ?? $user->username,
            'bio' => $data['bio'] ?? $user->bio,
            'email' => $data['email'] ?? $user->email,
            'phone' => $data['phone'] ?? $user->phone,
            'title' => array_key_exists('title', $data) ? $data['title'] : $user->title,
            'session_price' => array_key_exists('session_price', $data) ? (int) User::effectiveSessionPrice($data['session_price']) : $user->session_price,
            'experience_years' => array_key_exists('experience_years', $data) ? $data['experience_years'] : $user->experience_years,
            'gender' => $data['gender'] ?? $user->gender,
            'birth_date' => $data['birth_date'] ?? $user->birth_date,
            'city' => array_key_exists('city', $data) ? $data['city'] : $user->city,
            'iban' => array_key_exists('iban', $data) ? $data['iban'] : $user->iban,
            'iban_name' => array_key_exists('iban_name', $data) ? $data['iban_name'] : $user->iban_name,
            'iban_bank' => array_key_exists('iban_bank', $data) ? $data['iban_bank'] : $user->iban_bank,
            'work_start' => $workStart,
            'work_end' => $workEnd,
            'available_weekdays' => $availableWeekdays,
            'avatar_url' => $avatarPath,
            'profile_image' => $profileImagePath,
            'cover_image' => $coverImagePath,
            'identity_image' => $identityImagePath,
            'criminal_record' => $criminalRecordPath,
            'intro_video_path' => $introVideoPath,
            // An unrelated profile edit must not overwrite a concurrent
            // privacy change using this request's older User snapshot.
            ...(array_key_exists('is_private_account', $data)
                ? ['is_private_account' => (bool) $data['is_private_account']]
                : []),
        ]);

        if ($isPsychologist && $request->has('service_area_ids')) {
            $ids = collect(Arr::wrap($request->input('service_area_ids')))
                ->filter()
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values();
            $user->serviceAreas()->sync($ids);
        }

        $hasCompletedRoomTraining = Certificate::query()
            ->where('user_id', $user->id)
            ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
            ->exists();
        $effectiveRoomCreatePermission = (bool) ($user->can_create_room
            || ($user->role === 'psychologist' && (bool) $user->is_psychologist_approved && $hasCompletedRoomTraining)
            || ((bool) $user->is_room_manager_candidate && $hasCompletedRoomTraining));

        return response()->json([
            'id' => $user->id,
            'name' => $user->name,
            'full_name' => $user->name,
            'username' => $user->username,
            'role' => $user->role,
            'bio' => $user->bio,
            'email' => $user->email,
            'phone' => $user->phone,
            'gender' => $user->gender,
            'birth_date' => $user->birth_date,
            'city' => $user->city,
            'work_start' => $user->work_start,
            'work_end' => $user->work_end,
            'available_weekdays' => $this->normalizeAvailableWeekdays($user->available_weekdays),
            'avatar_url' => $user->avatar_url,
            'profile_image' => $user->profile_image ? 'storage/' . $user->profile_image : null,
            'cover_image' => $user->cover_image ? 'storage/' . $user->cover_image : null,
            'identity_image' => $user->identity_image ? 'storage/' . $user->identity_image : null,
            'criminal_record' => $user->criminal_record ? 'storage/' . $user->criminal_record : null,
            'intro_video' => $user->intro_video_path ? 'storage/' . $user->intro_video_path : null,
            'is_private_account' => (bool) $user->is_private_account,
            'is_premium' => (bool) $user->is_premium && (!$user->premium_until || $user->premium_until->isFuture()),
            'has_premium_badge' => (bool) $user->is_premium,
            'premium_until' => optional($user->premium_until)?->toISOString(),
            'is_own_profile' => true,
            'follow_status' => 'self',
            'can_view_posts' => true,
            'stats' => [
                'posts' => Post::where('user_id', $user->id)->count(),
                'followers' => UserFollow::where('followed_id', $user->id)->where('status', 'accepted')->count(),
                'following' => UserFollow::where('follower_id', $user->id)->where('status', 'accepted')->count(),
            ],
            'verified' => $this->isVerifiedPsychologist($user->id),
            'is_psychologist_approved' => (bool) $user->is_psychologist_approved,
            'education_all_approved' => $educationAllApproved,
            'is_room_manager_candidate' => (bool) $user->is_room_manager_candidate,
            'can_create_room' => $effectiveRoomCreatePermission,
            'title' => $user->title,
            'session_price' => $user->session_price,
            'session_fee' => $user->session_price,
            'appointment_fee' => $user->session_price,
            'price' => $user->session_price,
            'experience_years' => $user->experience_years,
            'working_hours_schedule' => $user->working_hours_schedule,
            'blocked_time_ranges' => $this->extractBlockedTimeRanges($user->working_hours_schedule),
            'service_areas' => $user->serviceAreas()->select('service_areas.id as id', 'service_areas.title as title')->get(),
        ]);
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

    private function emptyToNull(mixed $value): mixed
    {
        return is_string($value) && trim($value) === '' ? null : $value;
    }

    private function normalizeAvailableWeekdays(mixed $weekdays): array
    {
        $values = collect(is_array($weekdays) ? $weekdays : self::DEFAULT_AVAILABLE_WEEKDAYS)
            ->map(fn ($day) => (int) $day)
            ->filter(fn ($day) => $day >= 1 && $day <= 7)
            ->unique()
            ->sort()
            ->values()
            ->all();

        return count($values) ? $values : self::DEFAULT_AVAILABLE_WEEKDAYS;
    }

    private function deleteStoredFile(?string $path): void
    {
        if (!$path || Str::startsWith($path, ['http://', 'https://'])) {
            return;
        }

        Storage::disk('public')->delete(ltrim($path, '/'));
    }
}
