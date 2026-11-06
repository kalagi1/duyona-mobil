<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Mail\AccountSecurityCode;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

class AccountSecurityController extends Controller
{
    private function failure(string $message, int $status = 422, array $extra = [])
    {
        return response()->json(['message' => $message] + $extra, $status);
    }

    private function target(Request $request, string $purpose): string
    {
        return hash('sha256', $purpose === 'email' ? strtolower(trim($request->string('new_email'))) : 'password');
    }

    private function sessionId(Request $request): string
    {
        $id = optional($request->user()->currentAccessToken())->id;
        if ($id) {
            return 'access:'.$id;
        }

        return $request->hasSession() ? 'web:'.hash('sha256', $request->session()->getId()) : '';
    }

    public function requestCode(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string|max:1024',
            'purpose' => 'required|in:password,email',
            'new_email' => 'required_if:purpose,email|nullable|email|max:255|unique:users,email',
        ]);

        return DB::transaction(function () use ($request) {
            $user = User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            if (! Hash::check($request->current_password, $user->password)) {
                return $this->failure('Mevcut şifren hatalı.');
            }
            if (! filter_var($user->email, FILTER_VALIDATE_EMAIL)) {
                return $this->failure('Hesabında geçerli bir kayıtlı e-posta bulunamadı.');
            }
            if ($this->sessionId($request) === '') {
                return $this->failure('Yeniden giriş yap.', 401);
            }
            $previous = DB::table('account_security_codes')->where('user_id', $user->id)->first();
            $windowActive = $previous && now()->lt(\Carbon\Carbon::parse($previous->window_started_at)->addHour());
            if ($previous && now()->lt(\Carbon\Carbon::parse($previous->sent_at)->addSeconds(60))) {
                return $this->failure('Yeni kod için biraz bekle.', 429, ['retry_after' => max(1, 60 - (int) \Carbon\Carbon::parse($previous->sent_at)->diffInSeconds(now()))]);
            }
            if ($windowActive && ($previous->send_count >= 5 || $previous->attempts >= 5)) {
                return $this->failure('Güvenlik sınırına ulaştın. Daha sonra tekrar dene.', 429, ['retry_after' => max(1, (int) now()->diffInSeconds(\Carbon\Carbon::parse($previous->window_started_at)->addHour()))]);
            }
            $mailer = (string) config('mail.password_reset_mailer', 'smtp');
            if (in_array($mailer, ['log', 'array', 'failover', 'roundrobin'], true)) {
                return $this->failure('E-posta gönderilemedi. Lütfen daha sonra tekrar dene.', 503);
            }
            $code = (string) random_int(100000, 999999);
            try {
                Mail::mailer($mailer)->to($user->email)->send(new AccountSecurityCode($code, $request->purpose));
            } catch (\Throwable $e) {
                return $this->failure('E-posta gönderilemedi. Lütfen daha sonra tekrar dene.', 503);
            }
            DB::table('account_security_codes')->updateOrInsert(['user_id' => $user->id], [
                'code_hash' => Hash::make($code), 'email' => $user->email,
                'purpose' => $request->purpose, 'target_hash' => $this->target($request, $request->purpose),
                'password_signature' => hash('sha256', $user->password),
                'session_id' => $this->sessionId($request),
                'expires_at' => now()->addMinutes(10), 'sent_at' => now(),
                'attempts' => $windowActive ? $previous->attempts : 0,
                'window_started_at' => $windowActive ? $previous->window_started_at : now(),
                'send_count' => $windowActive ? $previous->send_count + 1 : 1,
            ]);

            return response()->json(['message' => 'Kod kayıtlı e-posta adresine gönderildi.', 'expires_in' => 600, 'retry_after' => 60]);
        });
    }

    public function changePassword(Request $request)
    {
        return $this->confirm($request, 'password');
    }

    public function changeEmail(Request $request)
    {
        return $this->confirm($request, 'email');
    }

    private function confirm(Request $request, string $purpose)
    {
        $request->validate([
            'current_password' => 'required|string|max:1024', 'code' => 'required|digits:6',
        ] + ($purpose === 'password' ? ['new_password' => 'required|string|min:8|max:128|confirmed'] : ['new_email' => 'required|email|max:255|unique:users,email']));

        return DB::transaction(function () use ($request, $purpose) {
            $user = User::whereKey($request->user()->id)->lockForUpdate()->firstOrFail();
            $record = DB::table('account_security_codes')->where('user_id', $user->id)->first();
            if (! $record) {
                return $this->failure('Önce e-posta doğrulama kodu iste.');
            }
            if ($record->attempts >= 5) {
                return $this->failure('Çok fazla hatalı deneme. Daha sonra yeni kod iste.', 429);
            }
            if (now()->gte(\Carbon\Carbon::parse($record->expires_at))) {
                return $this->failure('Kodun süresi doldu. Yeni kod iste.', 422, ['code' => 'CODE_EXPIRED']);
            }
            if ($record->email !== $user->email || $record->password_signature !== hash('sha256', $user->password)) {
                return $this->failure('Hesap bilgileri değişti. Yeni kod iste.');
            }
            if ($record->purpose !== $purpose || ! hash_equals($record->target_hash, $this->target($request, $purpose)) || $record->session_id !== $this->sessionId($request)) {
                return $this->failure('Kod bu işlem veya oturum için geçerli değil.');
            }
            if (! Hash::check($request->code, $record->code_hash) || ! Hash::check($request->current_password, $user->password)) {
                DB::table('account_security_codes')->where('user_id', $user->id)->increment('attempts');

                return $this->failure('Kod veya mevcut şifre hatalı.', $record->attempts + 1 >= 5 ? 429 : 422);
            }
            if ($purpose === 'password' && Hash::check($request->new_password, $user->password)) {
                return $this->failure('Yeni şifre eskisiyle aynı olamaz.');
            }
            $user->forceFill($purpose === 'password' ? ['password' => Hash::make($request->new_password), 'remember_token' => Str::random(60)] : ['email' => strtolower(trim($request->new_email)), 'email_verified_at' => null, 'remember_token' => Str::random(60)])->save();
            DB::table('account_security_codes')->where('user_id', $user->id)->delete();
            // Revoke access AND refresh tokens, including this session, atomically.
            $user->tokens()->delete();
            DB::table('password_reset_tokens')->where('email', $record->email)->delete();
            // Fail closed if recovery grants cannot be invalidated.
            Cache::forget('forgot_password_code:user:'.$user->id);
            Cache::forget('forgot_password_verified:user:'.$user->id);
            if (Schema::hasTable('sessions')) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }

            return response()->json(['message' => $purpose === 'password' ? 'Şifren güncellendi. Güvenlik için tüm oturumların kapatıldı.' : 'E-posta adresin güncellendi. Yeniden giriş yap.', 'reauthenticate' => true]);
        });
    }
}
