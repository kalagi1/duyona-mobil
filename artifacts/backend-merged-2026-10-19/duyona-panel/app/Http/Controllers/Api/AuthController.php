<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\PasswordResetCode;
use App\Mail\WelcomeMail;
use App\Models\User;
use App\Services\AgreementService;
use App\Services\NetgsmSmsService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    private const REGISTRATION_USERNAME_RULES = ['bail', 'required', 'string', 'max:255', 'regex:/\A[A-Za-z0-9_.]+\z/'];

    private function adminAlertPhone(): string
    {
        return config('services.duyona.admin_phone', '05441558913');
    }

    public function __construct(
        private readonly NetgsmSmsService $netgsmSmsService,
        private readonly AgreementService $agreementService,
    ) {
    }

    public function register(Request $request)
    {
        $normalizedRole = trim((string) $request->input('role', 'user'));
        if (!in_array($normalizedRole, ['psychologist', 'user', 'room_manager'], true)) {
            $normalizedRole = 'user';
        }
        $request->merge(['role' => $normalizedRole]);

        // Multipart calismayan sunucularda istemci "<alan>_base64" gonderir.
        foreach (['document', 'criminal_record'] as $docField) {
            if (!$request->hasFile($docField)) {
                $b64 = \App\Support\Base64Media::toUploadedFile(
                    $request->input($docField . '_base64'),
                    $docField
                );
                if ($b64) {
                    $request->files->set($docField, $b64);
                }
            }
        }

        $rules = [
            'name' => 'required|string|max:255',
            'username' => [...self::REGISTRATION_USERNAME_RULES, 'unique:users,username'],
            'email' => 'required|email|unique:users,email',
            'password' => 'required|min:6',
            'phone' => 'nullable|string|max:30|unique:users,phone',
            'gender' => 'nullable|string|max:20',
            'birth_date' => 'nullable|date',
            // 'room_manager' masa yöneticisi başvurusu için özel bir mod; DB'de role='user' olarak saklanır.
            'role' => 'nullable|in:psychologist,user,room_manager',
            // Psikolog ve masa yöneticisi başvurularında yüklenen belge.
            'document' => 'required_if:role,psychologist,room_manager|file|mimes:pdf,jpg,jpeg,png|max:51200',
            'criminal_record' => 'required_if:role,psychologist|file|mimes:pdf,jpg,jpeg,png|max:51200',
            'tax_number' => 'nullable|string|max:32',
        ];

        if ($normalizedRole === 'psychologist') {
            $rules['psychologist_agreement_accepted'] = ['required', 'accepted'];
            $rules['psychologist_agreement_version'] = ['required', 'string', 'max:40'];
        }

        $request->validate($rules, $this->registerValidationMessages());

        $phone = trim((string) $request->input('phone', ''));
        if ($phone !== '') {
            $phoneCacheKey = $this->phoneCacheKey($phone);

            if (!Cache::get('sms_verified:' . $phoneCacheKey)) {
                return response()->json(['message' => 'Telefon numarası doğrulanmadı.'], 422);
            }
        }

        $appliedRoomManager = $request->input('role') === 'room_manager';

        $documentPath = null;
        if ($request->hasFile('document')) {
            $folder = $appliedRoomManager ? 'room-manager-applications' : 'psychologist-applications';
            $documentPath = $request->file('document')->store($folder, 'public');
        }

        $criminalRecordPath = null;
        if ($request->input('role') === 'psychologist' && $request->hasFile('criminal_record')) {
            $criminalRecordPath = $request->file('criminal_record')->store('records', 'public');
        }

        // Masa yöneticisi başvurusu aslında normal kullanıcı rolünde saklanır;
        // applied_room_manager=true olarak işaretlenir ve admin onayını bekler.
        $dbRole = $appliedRoomManager ? 'user' : ($request->input('role') ?? 'user');

        $user = User::create([
            'name' => $request->name,
            'username' => $request->username,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            'phone' => $phone !== '' ? $phone : null,
            'gender' => $request->filled('gender') ? $request->input('gender') : null,
            'birth_date' => $request->filled('birth_date') ? $request->input('birth_date') : null,
            'role' => $dbRole,
            'criminal_record' => $criminalRecordPath,
            'tax_number' => $request->input('role') === 'psychologist' ? trim((string) $request->input('tax_number')) : null,
            'applied_room_manager' => $appliedRoomManager,
            'room_manager_document_path' => $appliedRoomManager ? $documentPath : null,
        ]);

        // Psikolog başvurusunda belgeyi UserEducation kaydıyla saklıyoruz ki
        // mevcut admin onay akışı (eğitim onayı) değişmesin.
        if ($request->input('role') === 'psychologist' && $documentPath) {
            \App\Models\UserEducation::create([
                'user_id' => $user->id,
                'school' => 'Başvuru Belgesi',
                'degree' => 'Diploma / Lisans',
                'diploma_path' => $documentPath,
                'is_approved' => false,
            ]);
        }

        if ($request->input('role') === 'psychologist') {
            $agreement = $this->agreementService->renderPsychologistAgreement([
                'name' => $user->name,
                'email' => $user->email,
                'phone' => $user->phone,
                'tax_number' => $user->tax_number,
                'iban' => $user->iban,
            ]);

            $this->agreementService->storeAcceptance(
                $user,
                $agreement,
                [
                    'role' => 'psychologist',
                    'accepted_version' => $request->input('psychologist_agreement_version'),
                ],
                $request,
                'user_registration',
                (string) $user->id,
            );
        }

        $this->sendAdminRegistrationAlert($user);

        // Hoş geldin e-postası
        if ($user->email) {
            try {
                Mail::to($user->email)->send(new WelcomeMail($user->name));
            } catch (\Exception $e) {
                \Log::warning('Hoş geldin e-postası gönderilemedi: ' . $e->getMessage());
            }
        }

        if ($phone !== '') {
            $phoneCacheKey = $this->phoneCacheKey($phone);
            Cache::forget('sms_code:' . $phoneCacheKey);
            Cache::forget('sms_verified:' . $phoneCacheKey);
        }

        return response()->json([
            'user' => $user,
            ...$this->issueAuthTokens($user),
        ]);
    }

    public function login(Request $request)
    {
        $request->validate([
            'identifier' => 'nullable|string|required_without:email',
            'email' => 'nullable|string|required_without:identifier',
            'password' => 'required',
        ]);

        $identifier = trim((string) ($request->input('identifier') ?: $request->input('email')));
        $user = $this->findUserByIdentifier($identifier);

        if (!$user || !Hash::check($request->password, $user->password)) {
            return response()->json(['message' => 'Bilgiler hatalı'], 401);
        }

        if ($user->is_banned) {
            return response()->json(['message' => 'Hesabınız kalıcı olarak yasaklanmıştır.', 'status' => 'banned'], 403);
        }

        if ($user->is_suspended) {
            if ($user->suspended_until && \Illuminate\Support\Carbon::parse($user->suspended_until)->isPast()) {
                $user->update(['is_suspended' => false, 'suspend_reason' => null, 'suspended_at' => null, 'suspended_until' => null, 'suspended_by' => null]);
            } else {
                $until = $user->suspended_until ? \Illuminate\Support\Carbon::parse($user->suspended_until)->format('d.m.Y H:i') : null;
                return response()->json([
                    'message' => 'Hesabınız askıya alınmıştır.' . ($until ? " ({$until} tarihine kadar)" : ''),
                    'status' => 'suspended',
                    'reason' => $user->suspend_reason,
                    'suspended_until' => $user->suspended_until,
                ], 403);
            }
        }

        return response()->json([
            'user' => $user,
            ...$this->issueAuthTokens($user),
        ]);
    }

    public function loginWithGoogle(Request $request)
    {
        $data = $request->validate([
            'id_token' => 'required|string',
            'platform' => 'nullable|string|max:20',
        ]);

        $googleUser = $this->fetchGoogleUserFromIdToken($data['id_token']);

        $user = User::query()
            ->where('google_id', $googleUser['google_id'])
            ->orWhere('email', $googleUser['email'])
            ->first();

        if ($user) {
            $updates = [];

            if (!$user->google_id) {
                $updates['google_id'] = $googleUser['google_id'];
            }

            if (!$user->auth_provider) {
                $updates['auth_provider'] = 'google';
            }

            if (!$user->avatar_url && !empty($googleUser['avatar_url'])) {
                $updates['avatar_url'] = $googleUser['avatar_url'];
            }

            if (!$user->email_verified_at) {
                $updates['email_verified_at'] = now();
            }

            if (!empty($updates)) {
                $user->forceFill($updates)->save();
                $user->refresh();
            }
        } else {
            $user = User::create([
                'name' => $googleUser['name'],
                'username' => $this->generateUniqueUsername($googleUser['username_seed']),
                'email' => $googleUser['email'],
                'password' => Hash::make(Str::random(40)),
                'role' => 'user',
                'auth_provider' => 'google',
                'google_id' => $googleUser['google_id'],
                'avatar_url' => $googleUser['avatar_url'],
                'email_verified_at' => now(),
            ]);
        }

        if ($user->is_banned) {
            return response()->json(['message' => 'Hesabınız kalıcı olarak yasaklanmıştır.', 'status' => 'banned'], 403);
        }

        if ($user->is_suspended) {
            if ($user->suspended_until && \Illuminate\Support\Carbon::parse($user->suspended_until)->isPast()) {
                $user->update(['is_suspended' => false, 'suspend_reason' => null, 'suspended_at' => null, 'suspended_until' => null, 'suspended_by' => null]);
            } else {
                $until = $user->suspended_until ? \Illuminate\Support\Carbon::parse($user->suspended_until)->format('d.m.Y H:i') : null;
                return response()->json([
                    'message' => 'Hesabınız askıya alınmıştır.' . ($until ? " ({$until} tarihine kadar)" : ''),
                    'status' => 'suspended',
                    'reason' => $user->suspend_reason,
                    'suspended_until' => $user->suspended_until,
                ], 403);
            }
        }

        return response()->json([
            'user' => $user,
            ...$this->issueAuthTokens($user),
        ]);
    }

    public function requestLoginCode(Request $request)
    {
        $data = $request->validate([
            'identifier' => 'required|string',
            'password' => 'required|string',
        ]);

        $user = $this->findUserByIdentifier($data['identifier']);
        if (!$user || !Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Bilgiler hatalı.'], 401);
        }

        $code = (string) random_int(100000, 999999);
        $result = $this->netgsmSmsService->sendVerificationCode($user->phone, $code);

        if (!$result['success']) {
            return response()->json([
                'message' => $result['message'] ?? 'Kod gönderilemedi.',
                'detail' => $result['response'] ?? null,
            ], 422);
        }

        Cache::put($this->loginCodeCacheKey($user), $code, now()->addMinutes(10));

        return response()->json([
            'message' => 'Giriş doğrulama kodu gönderildi.',
            'phone_masked' => $this->maskPhone($user->phone),
        ]);
    }

    public function verifyLoginCode(Request $request)
    {
        $data = $request->validate([
            'identifier' => 'required|string',
            'password' => 'required|string',
            'code' => 'required|string|max:10',
        ]);

        $user = $this->findUserByIdentifier($data['identifier']);
        if (!$user || !Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Bilgiler hatalı.'], 401);
        }

        $cacheKey = $this->loginCodeCacheKey($user);
        $cached = Cache::get($cacheKey);
        if (!$cached || $cached !== $data['code']) {
            return response()->json(['message' => 'Kod hatalı.'], 422);
        }

        Cache::forget($cacheKey);

        if ($user->is_banned) {
            return response()->json(['message' => 'Hesabınız kalıcı olarak yasaklanmıştır.', 'status' => 'banned'], 403);
        }

        if ($user->is_suspended) {
            if ($user->suspended_until && \Illuminate\Support\Carbon::parse($user->suspended_until)->isPast()) {
                $user->update(['is_suspended' => false, 'suspend_reason' => null, 'suspended_at' => null, 'suspended_until' => null, 'suspended_by' => null]);
            } else {
                $until = $user->suspended_until ? \Illuminate\Support\Carbon::parse($user->suspended_until)->format('d.m.Y H:i') : null;
                return response()->json([
                    'message' => 'Hesabınız askıya alınmıştır.' . ($until ? " ({$until} tarihine kadar)" : ''),
                    'status' => 'suspended',
                    'reason' => $user->suspend_reason,
                    'suspended_until' => $user->suspended_until,
                ], 403);
            }
        }

        return response()->json([
            'user' => $user,
            ...$this->issueAuthTokens($user),
        ]);
    }

    public function requestForgotPasswordCode(Request $request)
    {
        $method = $this->forgotPasswordMethod($request);

        if ($method === 'email') {
            $data = $request->validate([
                'email' => 'required|email',
            ], [
                'email.required' => 'E-posta adresi zorunludur.',
                'email.email' => 'Geçerli bir e-posta adresi girin.',
            ]);

            $user = User::where('email', $data['email'])->first();
            if (!$user) {
                return response()->json(['message' => 'Bu e-posta ile eşleşen kullanıcı bulunamadı.'], 404);
            }

            $code = (string) random_int(100000, 999999);

            $mailer = (string) config('mail.password_reset_mailer', 'smtp');
            try {
                $transport = config("mail.mailers.{$mailer}.transport");
                if (!$transport || in_array($transport, ['log', 'array', 'failover', 'roundrobin'], true)) {
                    throw new \RuntimeException('Password reset requires a direct delivery mailer.');
                }
                Mail::mailer($mailer)->to($user->email)->send(new PasswordResetCode($user->name, $code));
            } catch (\Throwable $e) {
                \Log::warning('Şifre sıfırlama e-postası gönderilemedi.', [
                    'mailer' => $mailer,
                    'exception' => get_class($e),
                ]);
                return response()->json(['message' => 'E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin.'], 503);
            }

            // Failed resends must not invalidate a code the user already received.
            Cache::put($this->forgotPasswordCodeCacheKey($user), $code, now()->addMinutes(10));
            Cache::forget($this->forgotPasswordVerifiedCacheKey($user));

            return response()->json([
                'message' => 'Şifre sıfırlama kodu e-posta adresinize gönderildi.',
                'method' => 'email',
                'email_masked' => $this->maskEmail($user->email),
            ]);
        }

        // Telefonla başlayan eski istemciler için SMS desteği.
        $data = $request->validate([
            'phone' => 'required|string|max:30',
        ], [
            'phone.required' => 'Telefon numarası zorunludur.',
        ]);

        $user = $this->findUserByPhone($data['phone']);
        if (!$user) {
            return response()->json(['message' => 'Bu bilgiyle eşleşen kullanıcı bulunamadı.'], 404);
        }

        if (!$user->phone) {
            return response()->json(['message' => 'Bu hesap için kayıtlı telefon numarası bulunamadı.'], 422);
        }

        $code = (string) random_int(100000, 999999);
        $result = $this->netgsmSmsService->sendVerificationCode($user->phone, $code);

        if (!$result['success']) {
            return response()->json([
                'message' => $result['message'] ?? 'Kod gönderilemedi.',
                'detail' => $result['response'] ?? null,
            ], 422);
        }

        Cache::put($this->forgotPasswordCodeCacheKey($user), $code, now()->addMinutes(10));
        Cache::forget($this->forgotPasswordVerifiedCacheKey($user));

        return response()->json([
            'message' => 'Şifre sıfırlama kodu gönderildi.',
            'method' => 'sms',
            'phone_masked' => $this->maskPhone((string) $user->phone),
        ]);
    }

    public function verifyForgotPasswordCode(Request $request)
    {
        $method = $this->forgotPasswordMethod($request);

        $data = $request->validate([
            'phone' => $method === 'sms' ? 'required|string|max:30' : 'nullable',
            'email' => $method === 'email' ? 'required|email' : 'nullable',
            'code' => 'required|string|max:10',
        ]);

        $user = $method === 'email'
            ? User::where('email', $data['email'])->first()
            : $this->findUserByPhone($data['phone'] ?? '');

        if (!$user) {
            return response()->json(['message' => 'Bu bilgiyle eşleşen kullanıcı bulunamadı.'], 404);
        }

        $cacheKey = $this->forgotPasswordCodeCacheKey($user);
        $cached = Cache::get($cacheKey);
        if (!$cached || $cached !== $data['code']) {
            return response()->json(['message' => 'Kod hatalı.'], 422);
        }

        Cache::put($this->forgotPasswordVerifiedCacheKey($user), true, now()->addMinutes(15));

        return response()->json([
            'message' => 'Kod doğrulandı.',
            'method' => $method,
            'phone_masked' => $user->phone ? $this->maskPhone((string) $user->phone) : null,
            'email_masked' => $user->email ? $this->maskEmail($user->email) : null,
        ]);
    }

    public function resetForgotPassword(Request $request)
    {
        $method = $this->forgotPasswordMethod($request);

        $data = $request->validate([
            'phone' => $method === 'sms' ? 'required|string|max:30' : 'nullable',
            'email' => $method === 'email' ? 'required|email' : 'nullable',
            'password' => 'required|string|min:6|confirmed',
        ], [
            'password.confirmed' => 'Şifre tekrarı eşleşmiyor.',
        ]);

        $user = $method === 'email'
            ? User::where('email', $data['email'])->first()
            : $this->findUserByPhone($data['phone'] ?? '');

        if (!$user) {
            return response()->json(['message' => 'Bu bilgiyle eşleşen kullanıcı bulunamadı.'], 404);
        }

        if (!Cache::get($this->forgotPasswordVerifiedCacheKey($user))) {
            return response()->json(['message' => 'Önce doğrulama kodunu gir.'], 422);
        }

        $user->forceFill([
            'password' => Hash::make($data['password']),
        ])->save();

        Cache::forget($this->forgotPasswordCodeCacheKey($user));
        Cache::forget($this->forgotPasswordVerifiedCacheKey($user));

        return response()->json([
            'message' => 'Şifren başarıyla güncellendi.',
        ]);
    }

    public function refreshToken(Request $request)
    {
        $data = $request->validate([
            'refresh_token' => 'required|string',
        ]);

        return DB::transaction(function () use ($request, $data) {
            $found = PersonalAccessToken::findToken($data['refresh_token']);
            $refreshModel = $found ? PersonalAccessToken::query()->lockForUpdate()->find($found->getKey()) : null;
            $user = $refreshModel?->tokenable;
            if (!$user instanceof User || $refreshModel->name !== 'refresh' || !$refreshModel->can('refresh')) {
                return response()->json(['code' => 'REFRESH_TOKEN_INVALID', 'message' => 'Refresh token geçersiz.'], 401);
            }
            if ($refreshModel->expires_at?->isPast()) {
                return response()->json(['code' => 'REFRESH_TOKEN_EXPIRED', 'message' => 'Refresh token süresi dolmuş.'], 401);
            }

            if ($user->is_banned) {
                return response()->json(['message' => 'Hesabınız kalıcı olarak yasaklanmıştır.', 'status' => 'banned'], 403);
            }
            if ($user->is_suspended) {
                if ($user->suspended_until && \Illuminate\Support\Carbon::parse($user->suspended_until)->isPast()) {
                    $user->update(['is_suspended' => false, 'suspend_reason' => null, 'suspended_at' => null, 'suspended_until' => null, 'suspended_by' => null]);
                } else {
                    $until = $user->suspended_until ? \Illuminate\Support\Carbon::parse($user->suspended_until)->format('d.m.Y H:i') : null;
                    return response()->json([
                        'message' => 'Hesabınız askıya alınmıştır.' . ($until ? " ({$until} tarihine kadar)" : ''),
                        'status' => 'suspended',
                        'reason' => $user->suspend_reason,
                        'suspended_until' => $user->suspended_until,
                    ], 403);
                }
            }

            $accessToken = $request->bearerToken();
            $accessModel = $accessToken ? PersonalAccessToken::findToken($accessToken) : null;
            if ($accessModel && $accessModel->name === 'access'
                && (int) $accessModel->tokenable_id === (int) $user->id
                && $accessModel->tokenable_type === $user->getMorphClass()) {
                $accessModel->delete();
            }
            // Keep the refresh credential usable if the client never receives this response.
            $refreshExpiresAt = $this->refreshTokenExpiresAt();
            if (!$refreshModel->expires_at || $refreshModel->expires_at->lt($refreshExpiresAt)) {
                $refreshModel->forceFill(['expires_at' => $refreshExpiresAt])->save();
            }

            return response()->json([
                'user' => $user,
                ...$this->issueAccessToken($user),
                'refresh_token' => $data['refresh_token'],
                'refresh_token_expires_at' => $refreshModel->expires_at->toISOString(),
            ])->header('Cache-Control', 'no-store');
        });
    }

    public function me(Request $request)
    {
        return $request->user();
    }

    public function logout(Request $request)
    {
        $request->user()->tokens()->delete();
        return response()->json(['message' => 'Çıkış yapıldı']);
    }

    public function deleteAccount(Request $request)
    {
        $data = $request->validate([
            'password' => 'required|string',
            'confirmation' => 'required|string',
        ]);

        $user = $request->user();

        if ($data['confirmation'] !== 'HESABIMI SIL') {
            return response()->json(['message' => 'Onay metni hatalı.'], 422);
        }

        if (!Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Şifre hatalı.'], 422);
        }

        DB::transaction(function () use ($user) {
            $user->tokens()->delete();
            $user->delete();
        });

        return response()->json(['message' => 'Hesap silindi.']);
    }

    public function sendSms(Request $request)
    {
        $data = $request->validate([
            'phone' => 'required|string|max:30',
        ], [
            'phone.required' => 'Telefon numarası zorunludur.',
        ]);

        $phoneCacheKey = $this->phoneCacheKey($data['phone']);
        $code = (string) random_int(100000, 999999);
        $result = $this->netgsmSmsService->sendVerificationCode($data['phone'], $code);

        if (!$result['success']) {
            return response()->json([
                'message' => $result['message'] ?? 'Kod gönderilemedi.',
                'detail' => $result['response'] ?? null,
            ], 422);
        }

        Cache::put('sms_code:' . $phoneCacheKey, $code, now()->addMinutes(10));
        Cache::forget('sms_verified:' . $phoneCacheKey);

        return response()->json([
            'message' => 'Kod gönderildi',
        ]);
    }

    public function checkCode(Request $request)
    {
        $data = $request->validate([
            'phone' => 'required|string|max:30',
            'code' => 'required|string|max:10',
        ], [
            'phone.required' => 'Telefon numarası zorunludur.',
            'code.required' => 'Doğrulama kodu zorunludur.',
        ]);

        $phoneCacheKey = $this->phoneCacheKey($data['phone']);
        $cached = Cache::get('sms_code:' . $phoneCacheKey);
        if (!$cached || $cached !== $data['code']) {
            return response()->json(['message' => 'Kod hatalı.'], 422);
        }

        Cache::put('sms_verified:' . $phoneCacheKey, true, now()->addMinutes(15));

        return response()->json(['message' => 'Doğrulandı']);
    }

    public function checkUsername(Request $request)
    {
        $data = $request->validate([
            'username' => self::REGISTRATION_USERNAME_RULES,
        ], $this->registerValidationMessages());

        $exists = User::where('username', $data['username'])->exists();
        if ($exists) {
            return response()->json(['message' => 'Bu kullanıcı adı kullanılıyor.'], 422);
        }

        return response()->json(['message' => 'Kullanıcı adı uygun.']);
    }

    public function checkRegister(Request $request)
    {
        // Bu endpoint kayıt akışının 3. adımında unique/format kontrolü için çağrılır;
        // şifre 4. adımda girildiği için burada zorunlu değildir.
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'username' => [...self::REGISTRATION_USERNAME_RULES, 'unique:users,username'],
            'email' => 'required|email|unique:users,email',
            'password' => 'nullable|string|min:6',
            'phone' => 'nullable|string|max:30|unique:users,phone',
        ], $this->registerValidationMessages());

        return response()->json([
            'message' => 'Kayıt bilgileri uygun.',
            'data' => $data,
        ]);
    }

    private function issueAuthTokens(User $user): array
    {
        $refreshExpiresAt = $this->refreshTokenExpiresAt();
        return [
            ...$this->issueAccessToken($user),
            'refresh_token' => $user->createToken('refresh', ['refresh'], $refreshExpiresAt)->plainTextToken,
            'refresh_token_expires_at' => $refreshExpiresAt->toISOString(),
        ];
    }

    private function issueAccessToken(User $user): array
    {
        $accessExpiresAt = now()->addMinutes(max(1, (int) config('sanctum.access_token_ttl_minutes', 1440)));
        $accessToken = $user
            ->createToken('access', ['*'], $accessExpiresAt)
            ->plainTextToken;

        return [
            'token' => $accessToken,
            'access_token' => $accessToken,
            'token_type' => 'Bearer',
            'access_token_expires_at' => $accessExpiresAt->toISOString(),
        ];
    }

    private function refreshTokenExpiresAt(): \Illuminate\Support\Carbon
    {
        return now()->addDays(max(1, (int) config('sanctum.refresh_token_ttl_days', 90)));
    }

    private function fetchGoogleUserFromIdToken(string $idToken): array
    {
        $response = Http::acceptJson()
            ->timeout(15)
            ->get('https://oauth2.googleapis.com/tokeninfo', [
                'id_token' => $idToken,
            ]);

        if (!$response->ok()) {
            throw ValidationException::withMessages([
                'id_token' => 'Google oturumu doğrulanamadı.',
            ]);
        }

        $payload = $response->json();
        $audience = (string) ($payload['aud'] ?? '');
        $allowedClientIds = config('services.google_auth.client_ids', []);

        if (!empty($allowedClientIds) && !in_array($audience, $allowedClientIds, true)) {
            throw ValidationException::withMessages([
                'id_token' => 'Google istemci kimliği bu backend ile eşleşmiyor.',
            ]);
        }

        $email = Str::lower(trim((string) ($payload['email'] ?? '')));
        $googleId = trim((string) ($payload['sub'] ?? ''));
        $emailVerifiedRaw = $payload['email_verified'] ?? false;
        $emailVerified = filter_var($emailVerifiedRaw, FILTER_VALIDATE_BOOL, FILTER_NULL_ON_FAILURE);

        if ($email === '' || $googleId === '') {
            throw ValidationException::withMessages([
                'id_token' => 'Google hesabından gerekli kullanıcı bilgileri alınamadı.',
            ]);
        }

        if ($emailVerified !== true) {
            throw ValidationException::withMessages([
                'id_token' => 'Google hesabının e-posta doğrulaması tamamlanmamış.',
            ]);
        }

        $name = trim((string) ($payload['name'] ?? ''));
        $usernameSeed = trim((string) ($payload['given_name'] ?? ''));

        if ($usernameSeed === '') {
            $usernameSeed = strstr($email, '@', true) ?: 'user';
        }

        if ($name === '') {
            $name = $usernameSeed;
        }

        return [
            'google_id' => $googleId,
            'email' => $email,
            'name' => $name,
            'username_seed' => $usernameSeed,
            'avatar_url' => (string) ($payload['picture'] ?? ''),
        ];
    }

    private function findUserByIdentifier(string $identifier): ?User
    {
        $identifier = trim($identifier);
        if ($identifier === '') {
            return null;
        }

        $query = User::query()
            ->where('email', $identifier)
            ->orWhere('username', $identifier);

        $phoneVariants = $this->phoneVariants($identifier);
        if (!empty($phoneVariants)) {
            $query->orWhereIn('phone', $phoneVariants);
        }

        return $query->first();
    }

    private function findUserByPhone(string $phone): ?User
    {
        $variants = $this->phoneVariants($phone);
        if (empty($variants)) {
            return null;
        }

        return User::query()->whereIn('phone', $variants)->first();
    }

    private function generateUniqueUsername(string $seed): string
    {
        $base = Str::lower(Str::slug($seed, ''));
        $base = substr($base !== '' ? $base : 'user', 0, 20);
        $candidate = $base;
        $attempt = 0;

        while (User::where('username', $candidate)->exists()) {
            $suffix = (string) random_int(100, 9999);
            $candidate = substr($base, 0, max(1, 20 - strlen($suffix))) . $suffix;

            $attempt++;
            if ($attempt > 20) {
                $candidate = 'user' . random_int(10000, 99999);
                break;
            }
        }

        return $candidate;
    }

    private function phoneVariants(string $phone): array
    {
        $digits = preg_replace('/\D+/', '', $phone) ?: '';
        if ($digits === '') {
            return [];
        }

        if (str_starts_with($digits, '90') && strlen($digits) === 12) {
            $digits = substr($digits, 2);
        } elseif (str_starts_with($digits, '0') && strlen($digits) === 11) {
            $digits = substr($digits, 1);
        }

        if (strlen($digits) !== 10) {
            return [];
        }

        return array_values(array_unique([
            $digits,
            '0' . $digits,
            '90' . $digits,
            '+90' . $digits,
        ]));
    }

    private function loginCodeCacheKey(User $user): string
    {
        return 'login_sms_code:' . $this->phoneCacheKey((string) $user->phone);
    }

    private function forgotPasswordMethod(Request $request): string
    {
        return $request->input('method') === 'email'
            || (!$request->filled('method') && $request->filled('email'))
            ? 'email' : 'sms';
    }

    private function forgotPasswordCodeCacheKey(User $user): string
    {
        return 'forgot_password_code:user:' . $user->id;
    }

    private function forgotPasswordVerifiedCacheKey(User $user): string
    {
        return 'forgot_password_verified:user:' . $user->id;
    }

    private function maskEmail(string $email): string
    {
        $parts = explode('@', $email);
        if (count($parts) !== 2) {
            return '***@***';
        }
        $name = $parts[0];
        $domain = $parts[1];
        $masked = strlen($name) <= 2
            ? $name[0] . '***'
            : substr($name, 0, 2) . str_repeat('*', max(1, strlen($name) - 2));

        return $masked . '@' . $domain;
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

    private function phoneCacheKey(string $phone): string
    {
        return preg_replace('/\D+/', '', $phone) ?: $phone;
    }

    private function sendAdminRegistrationAlert(User $user): void
    {
        if ($user->role === 'psychologist') {
            $roleLabel = 'Psikolog';
        } elseif ($user->applied_room_manager) {
            $roleLabel = 'Masa Yöneticisi';
        } else {
            $roleLabel = 'Kullanıcı';
        }

        $message = "{$roleLabel} kaydı oluşturuldu. Ad Soyad: {$user->name}. Telefon: {$user->phone}.";

        try {
            $result = $this->netgsmSmsService->sendMessage($this->adminAlertPhone(), $message);
            \Log::info('Admin kayıt SMS gönderildi', ['phone' => $this->adminAlertPhone(), 'role' => $roleLabel, 'result' => $result]);
        } catch (\Throwable $exception) {
            \Log::warning('Admin kayıt SMS gönderilemedi: ' . $exception->getMessage(), ['phone' => $this->adminAlertPhone(), 'role' => $roleLabel]);
        }
    }

    private function registerValidationMessages(): array
    {
        return [
            'name.required' => 'Ad soyad zorunludur.',
            'username.required' => 'Kullanıcı adı zorunludur.',
            'username.regex' => 'Kullanıcı adında yalnızca A–Z harfleri, rakam, alt çizgi (_) ve nokta (.) kullanabilirsiniz.',
            'email.required' => 'E-posta zorunludur.',
            'email.email' => 'Geçerli bir e-posta girin.',
            'email.unique' => 'Bu e-posta adresi zaten kullanılıyor.',
            'password.required' => 'Şifre zorunludur.',
            'password.min' => 'Şifre en az 6 karakter olmalıdır.',
            'phone.unique' => 'Bu telefon numarası zaten kullanılıyor.',
            'username.unique' => 'Bu kullanıcı adı zaten kullanılıyor.',
            'role.in' => 'Rol bilgisi geçersiz.',
            'document.required_if' => 'Seçtiğiniz hesap türü için lisans / diploma belgesi zorunludur.',
            'criminal_record.required_if' => 'Psikolog hesabı için sabıka kaydı zorunludur.',
            'psychologist_agreement_accepted.required_if' => 'Psikolog sözleşmesini onaylamalısınız.',
            'psychologist_agreement_accepted.accepted' => 'Psikolog sözleşmesini onaylamalısınız.',
        ];
    }
}
