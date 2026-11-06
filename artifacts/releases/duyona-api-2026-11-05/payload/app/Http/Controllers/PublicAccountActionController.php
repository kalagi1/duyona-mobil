<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\NetgsmSmsService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\View\View;

class PublicAccountActionController extends Controller
{
    private const MODE_ACCOUNT_DELETE = 'account-delete';
    private const MODE_DATA_DELETE = 'data-delete';

    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService
    ) {
    }

    public function showAccountDelete(): View
    {
        return $this->render(self::MODE_ACCOUNT_DELETE);
    }

    public function showDataDelete(): View
    {
        return $this->render(self::MODE_DATA_DELETE);
    }

    public function sendAccountDeleteCode(Request $request): RedirectResponse
    {
        return $this->sendCode($request, self::MODE_ACCOUNT_DELETE);
    }

    public function sendDataDeleteCode(Request $request): RedirectResponse
    {
        return $this->sendCode($request, self::MODE_DATA_DELETE);
    }

    public function confirmAccountDelete(Request $request): RedirectResponse
    {
        return $this->confirm($request, self::MODE_ACCOUNT_DELETE);
    }

    public function confirmDataDelete(Request $request): RedirectResponse
    {
        return $this->confirm($request, self::MODE_DATA_DELETE);
    }

    private function render(string $mode): View
    {
        $config = $this->modeConfig($mode);

        return view('public-account-action', [
            'mode' => $mode,
            'title' => $config['title'],
            'subtitle' => $config['subtitle'],
            'heroTitle' => $config['heroTitle'],
            'heroText' => $config['heroText'],
            'sendRoute' => $config['sendRoute'],
            'confirmRoute' => $config['confirmRoute'],
            'submitLabel' => $config['submitLabel'],
            'successLabel' => $config['successLabel'],
            'warningList' => $config['warningList'],
            'username' => old('username', session('username', '')),
            'maskedPhone' => session('masked_phone'),
            'otpSent' => (bool) session('otp_sent', false),
        ]);
    }

    private function sendCode(Request $request, string $mode): RedirectResponse
    {
        $data = $request->validate([
            'username' => 'required|string|max:255',
        ], [
            'username.required' => 'Kullanıcı adı zorunludur.',
        ]);

        $user = $this->findActiveUserByUsername($data['username']);
        if (!$user || !$user->phone) {
            return back()->withErrors([
                'username' => 'Bu kullanıcı adına ait aktif bir hesap bulunamadı.',
            ])->withInput();
        }

        $code = (string) random_int(100000, 999999);
        $result = $this->netgsmSmsService->sendVerificationCode((string) $user->phone, $code);

        if (!($result['success'] ?? False)) {
            return back()->withErrors([
                'username' => $result['message'] ?? 'Doğrulama kodu gönderilemedi.',
            ])->withInput();
        }

        Cache::put($this->codeCacheKey($mode, $user), $code, now()->addMinutes(10));

        return redirect()->route($this->modeConfig($mode)['showRoute'])->with([
            'status_message' => 'Doğrulama kodu kayıtlı telefon numarasına gönderildi.',
            'status_type' => 'success',
            'masked_phone' => $this->maskPhone((string) $user->phone),
            'username' => $user->username,
            'otp_sent' => true,
        ]);
    }

    private function confirm(Request $request, string $mode): RedirectResponse
    {
        $data = $request->validate([
            'username' => 'required|string|max:255',
            'code' => 'required|string|max:10',
        ], [
            'username.required' => 'Kullanıcı adı zorunludur.',
            'code.required' => 'Doğrulama kodu zorunludur.',
        ]);

        $user = $this->findActiveUserByUsername($data['username']);
        if (!$user) {
            return back()->withErrors([
                'username' => 'Bu kullanıcı adına ait aktif bir hesap bulunamadı.',
            ])->withInput();
        }

        $cacheKey = $this->codeCacheKey($mode, $user);
        $cachedCode = Cache::get($cacheKey);
        if (!$cachedCode || $cachedCode !== $data['code']) {
            return back()->withErrors([
                'code' => 'Doğrulama kodu hatalı.',
            ])->withInput();
        }

        DB::transaction(function () use ($mode, $user) {
            if ($mode === self::MODE_ACCOUNT_DELETE) {
                $this->deleteUserAccount($user);
                return;
            }

            $this->purgeUserData($user);
        });

        Cache::forget($cacheKey);

        return redirect()->route($this->modeConfig($mode)['showRoute'])->with([
            'status_message' => $mode === self::MODE_ACCOUNT_DELETE
                ? 'Hesap başarıyla silindi.'
                : 'Kullanıcıya ait içerik ve veriler başarıyla silindi.',
            'status_type' => 'success',
            'username' => '',
            'masked_phone' => null,
            'otp_sent' => false,
        ]);
    }

    private function deleteUserAccount(User $user): void
    {
        $this->purgeUserData($user);

        if (method_exists($user, 'tokens')) {
            $user->tokens()->delete();
        }

        $user->forceDelete();
    }

    private function purgeUserData(User $user): void
    {
        $userId = (int) $user->id;

        $postIds = $this->pluckIds('posts', 'id', fn ($query) => $query->where('user_id', $userId));
        $storyIds = $this->pluckIds('stories', 'id', fn ($query) => $query->where('user_id', $userId));
        $roomIds = $this->pluckIds('rooms', 'id', fn ($query) => $query->where('user_id', $userId));
        $conversationIds = $this->pluckIds('direct_conversation_participants', 'conversation_id', fn ($query) => $query->where('user_id', $userId));
        $complaintIds = $this->pluckIds('complaints', 'id', fn ($query) => $query->where('user_id', $userId));

        $this->deleteWhere('post_reports', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('post_likes', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('post_saves', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('post_comments', fn ($query) => $query->where('user_id', $userId));

        if (!empty($postIds)) {
            $this->deleteWhere('post_reports', fn ($query) => $query->whereIn('post_id', $postIds));
            $this->deleteWhere('post_likes', fn ($query) => $query->whereIn('post_id', $postIds));
            $this->deleteWhere('post_saves', fn ($query) => $query->whereIn('post_id', $postIds));
            $this->deleteWhere('post_comments', fn ($query) => $query->whereIn('post_id', $postIds));
            $this->deleteWhere('post_media', fn ($query) => $query->whereIn('post_id', $postIds));
            $this->deleteWhere('posts', fn ($query) => $query->whereIn('id', $postIds));
        }

        $this->deleteWhere('story_reports', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('story_views', fn ($query) => $query->where('user_id', $userId));

        if (!empty($storyIds)) {
            $this->deleteWhere('story_reports', fn ($query) => $query->whereIn('story_id', $storyIds));
            $this->deleteWhere('story_views', fn ($query) => $query->whereIn('story_id', $storyIds));
            $this->deleteWhere('stories', fn ($query) => $query->whereIn('id', $storyIds));
        }

        $this->deleteWhere('appointment_messages', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('daily_quotes', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('quick_notes', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('game_scores', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('sudoku_progress', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('lesson_completions', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('video_progress', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('video_completions', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('user_certificates', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('certificates', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('user_educations', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('user_device_tokens', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('user_notifications', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('room_category_reminder_preferences', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('psychologist_service_area', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('calendar_slots', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('close_friends', fn ($query) => $query->where('user_id', $userId)->orWhere('friend_id', $userId));
        $this->deleteWhere('user_follows', fn ($query) => $query->where('follower_id', $userId)->orWhere('followed_id', $userId));
        $this->deleteWhere('user_blocks', fn ($query) => $query->where('blocker_id', $userId)->orWhere('blocked_user_id', $userId));
        $this->deleteWhere('user_reports', fn ($query) => $query->where('reporter_id', $userId)->orWhere('reported_user_id', $userId));
        $this->deleteWhere('complaint_offers', fn ($query) => $query->where('psychologist_id', $userId));

        if (!empty($complaintIds)) {
            $this->deleteWhere('complaint_offers', fn ($query) => $query->whereIn('complaint_id', $complaintIds));
            $this->deleteWhere('complaints', fn ($query) => $query->whereIn('id', $complaintIds));
        }

        $this->deleteWhere('client_task_completions', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('client_notes', fn ($query) => $query->where('psychologist_id', $userId)->orWhere('client_user_id', $userId));
        $this->deleteWhere('client_tasks', fn ($query) => $query->where('psychologist_id', $userId)->orWhere('client_user_id', $userId));

        $this->deleteWhere('direct_messages', fn ($query) => $query->where('user_id', $userId));
        $this->deleteWhere('direct_conversation_participants', fn ($query) => $query->where('user_id', $userId));
        $this->updateWhere('direct_conversations', fn ($query) => $query->where('created_by_user_id', $userId), ['created_by_user_id' => null]);

        foreach ($conversationIds as $conversationId) {
            if (!Schema::hasTable('direct_conversation_participants') || !Schema::hasTable('direct_conversations')) {
                break;
            }
            $participantCount = DB::table('direct_conversation_participants')
                ->where('conversation_id', $conversationId)
                ->count();
            if ($participantCount === 0) {
                DB::table('direct_conversations')->where('id', $conversationId)->delete();
            }
        }

        $this->deleteWhere('room_join_requests', fn ($query) => $query->where('requester_id', $userId));
        if (!empty($roomIds)) {
            $this->deleteWhere('room_join_requests', fn ($query) => $query->whereIn('room_id', $roomIds));
            $this->deleteWhere('rooms', fn ($query) => $query->whereIn('id', $roomIds));
        }

        $this->updateWhere('appointments', fn ($query) => $query->where('cancelled_by_user_id', $userId), ['cancelled_by_user_id' => null]);

        $user->forceFill([
            'bio' => null,
            'profile_image' => null,
            'avatar_url' => null,
            'identity_image' => null,
            'criminal_record' => null,
            'intro_video_path' => null,
            'rating_count' => 0,
            'rating_avg' => 0,
            'available_weekdays' => null,
        ])->save();
    }

    private function deleteWhere(string $table, callable $callback): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }

        $query = DB::table($table);
        $callback($query);
        $query->delete();
    }

    private function updateWhere(string $table, callable $callback, array $values): void
    {
        if (!Schema::hasTable($table)) {
            return;
        }

        $query = DB::table($table);
        $callback($query);
        $query->update($values);
    }

    private function pluckIds(string $table, string $column, callable $callback): array
    {
        if (!Schema::hasTable($table)) {
            return [];
        }

        $query = DB::table($table);
        $callback($query);

        return $query->pluck($column)->map(fn ($value) => (int) $value)->all();
    }

    private function findActiveUserByUsername(string $username): ?User
    {
        $normalized = trim((string) $username);
        if ($normalized === '') {
            return null;
        }

        return User::query()->where('username', $normalized)->first();
    }

    private function codeCacheKey(string $mode, User $user): string
    {
        return sprintf('public_%s_sms_code:%s', $mode, $this->phoneCacheKey((string) $user->phone));
    }

    private function phoneCacheKey(string $phone): string
    {
        return preg_replace('/\D+/', '', $phone) ?: $phone;
    }

    private function maskPhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?: '';
        if (str_starts_with($digits, '90') && strlen($digits) === 12) {
            $digits = substr($digits, 2);
        }
        if (str_starts_with($digits, '0') && strlen($digits) === 11) {
            $digits = substr($digits, 1);
        }
        if (strlen($digits) !== 10) {
            return '+90';
        }

        return sprintf('+90 %s %s** **%s', substr($digits, 0, 3), substr($digits, 3, 2), substr($digits, -2));
    }

    private function modeConfig(string $mode): array
    {
        if ($mode === self::MODE_DATA_DELETE) {
            return [
                'showRoute' => 'public.data-delete.show',
                'sendRoute' => 'public.data-delete.send-code',
                'confirmRoute' => 'public.data-delete.confirm',
                'title' => 'Veri Silme',
                'subtitle' => 'Hesabın kalır, içeriklerin silinir',
                'heroTitle' => 'Tüm Kullanıcı Verilerini Sil',
                'heroText' => 'Kullanıcı adı doğrulandıktan sonra kayıtlı telefon numarasına SMS kodu gönderilir. Kod onaylanınca gönderiler, yorumlar, beğeniler, storyler, mesajlar ve kullanıcıya ait diğer içerikler silinir.',
                'submitLabel' => 'Verileri Sil',
                'successLabel' => 'Veriler silinecek',
                'warningList' => [
                    'Hesap kapanmaz, giriş yapmaya devam edebilirsin.',
                    'Gönderiler, yorumlar, beğeniler, storyler ve mesajlar silinir.',
                    'Profildeki medya ve ek içerikler temizlenir.',
                ],
            ];
        }

        return [
            'showRoute' => 'public.account-delete.show',
            'sendRoute' => 'public.account-delete.send-code',
            'confirmRoute' => 'public.account-delete.confirm',
            'title' => 'Hesap Silme',
            'subtitle' => 'Hesabını kalıcı olarak kaldır',
            'heroTitle' => 'Hesabı Tamamen Sil',
            'heroText' => 'Kullanıcı adını girdikten sonra kayıtlı telefon numarana SMS doğrulama kodu gönderilir. Kod doğrulanınca hesap ve kullanıcıya ait içerikler kalıcı olarak silinir.',
            'submitLabel' => 'Hesabı Sil',
            'successLabel' => 'Hesap silinecek',
            'warningList' => [
                'İşlem tamamlandıktan sonra hesap geri alınamaz.',
                'Kullanıcıya ait içerikler ve profil verileri kaldırılır.',
                'Doğrulama kodu yalnızca kayıtlı telefon numarasına gönderilir.',
            ],
        ];
    }
}
