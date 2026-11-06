<?php

namespace Tests\Feature;

use App\Mail\AccountSecurityCode;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class AccountSecurityCodeTest extends TestCase
{
    private User $user;

    private string $token;

    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        config(['app.key' => 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=', 'mail.password_reset_mailer' => 'smtp']);
        foreach (['0001_01_01_000000_create_users_table.php', '2026_02_03_112259_create_personal_access_tokens_table.php', '2026_11_05_120000_create_account_security_codes_table.php'] as $file) {
            (require database_path('migrations/'.$file))->up();
        }
        Schema::table('users', fn (Blueprint $table) => $table->softDeletes());
        $this->user = User::create(['name' => 'Test', 'email' => 'original@example.test', 'password' => 'old-test-password']);
        $this->token = $this->user->createToken('mobile')->plainTextToken;
        Mail::fake();
    }

    private function api(string $url, array $body = [], ?string $token = null)
    {
        app('auth')->forgetGuards();

        return $this->withToken($token ?? $this->token)->postJson('/api'.$url, $body);
    }

    private function issue(string $purpose = 'password', array $extra = [])
    {
        return $this->api('/profile/security-code', ['current_password' => 'old-test-password', 'purpose' => $purpose] + $extra);
    }

    private function code(): string
    {
        return Mail::sent(AccountSecurityCode::class)->last()->code;
    }

    private function change(array $extra = [])
    {
        return $this->api('/profile/change-password', $extra + ['current_password' => 'old-test-password', 'new_password' => 'new-test-password', 'new_password_confirmation' => 'new-test-password', 'code' => $this->code()]);
    }

    public function test_code_is_hashed_and_sent_only_to_registered_email(): void
    {
        $this->issue('password', ['email' => 'attacker@example.test'])->assertOk()->assertJsonPath('expires_in', 600);
        $record = DB::table('account_security_codes')->first();
        $this->assertNotSame($this->code(), $record->code_hash);
        $this->assertTrue(Hash::check($this->code(), $record->code_hash));
        Mail::assertSent(AccountSecurityCode::class, fn ($mail) => $mail->hasTo('original@example.test') && $mail->mailer === 'smtp');
    }

    public function test_old_password_route_cannot_bypass_code(): void
    {
        $this->api('/profile/change-password', ['current_password' => 'old-test-password', 'new_password' => 'new-test-password', 'new_password_confirmation' => 'new-test-password'])->assertUnprocessable();
        $this->assertTrue(Hash::check('old-test-password', $this->user->fresh()->password));
    }

    public function test_success_consumes_code_and_revokes_access_refresh_and_web_sessions(): void
    {
        $this->user->createToken('refresh', ['refresh']);
        $this->user->createToken('other');
        DB::table('sessions')->insert(['id' => 'web', 'user_id' => $this->user->id, 'payload' => '', 'last_activity' => time()]);
        $this->issue()->assertOk();
        $this->change()->assertOk()->assertJsonPath('reauthenticate', true);
        $this->assertTrue(Hash::check('new-test-password', $this->user->fresh()->password));
        $this->assertSame(0, $this->user->tokens()->count());
        $this->assertSame(0, DB::table('sessions')->count());
        $this->assertSame(0, DB::table('account_security_codes')->count());
        $this->change()->assertUnauthorized();
    }

    public function test_wrong_attempts_lock_code_without_resend_bypass(): void
    {
        $this->issue()->assertOk();
        $wrong = $this->code() === '111111' ? '222222' : '111111';
        for ($i = 0; $i < 5; $i++) {
            $this->change(['code' => $wrong])->assertStatus($i === 4 ? 429 : 422);
        }
        $this->change()->assertStatus(429);
        $this->travel(61)->seconds();
        $this->issue()->assertStatus(429);
        $this->assertTrue(Hash::check('old-test-password', $this->user->fresh()->password));
    }

    public function test_expiry_resend_cooldown_and_hourly_limit(): void
    {
        $this->issue()->assertOk();
        $this->issue()->assertStatus(429);
        $this->travel(601)->seconds();
        $this->change()->assertUnprocessable()->assertJsonPath('code', 'CODE_EXPIRED');
        $this->issue()->assertOk();
        $this->assertSame(2, DB::table('account_security_codes')->value('send_count'));
        for ($i = 0; $i < 3; $i++) {
            $this->travel(61)->seconds();
            $this->issue()->assertOk();
        }
        $this->travel(61)->seconds();
        $this->issue()->assertStatus(429);
    }

    public function test_binding_to_session_purpose_and_registered_email(): void
    {
        $this->issue()->assertOk();
        $other = $this->user->createToken('other')->plainTextToken;
        $this->api('/profile/change-password', ['current_password' => 'old-test-password', 'new_password' => 'new-test-password', 'new_password_confirmation' => 'new-test-password', 'code' => $this->code()], $other)->assertUnprocessable();
        $this->api('/profile/change-email', ['current_password' => 'old-test-password', 'new_email' => 'new@example.test', 'code' => $this->code()])->assertUnprocessable();
        $this->user->forceFill(['email' => 'changed@example.test'])->save();
        $this->change()->assertUnprocessable();
    }

    public function test_email_change_cannot_bypass_old_email_verification(): void
    {
        $this->api('/profile', ['email' => 'new@example.test'])->assertUnprocessable();
        $this->issue('email', ['new_email' => 'new@example.test'])->assertOk();
        $this->api('/profile/change-email', ['current_password' => 'old-test-password', 'new_email' => 'different@example.test', 'code' => $this->code()])->assertUnprocessable();
        $this->api('/profile/change-email', ['current_password' => 'old-test-password', 'new_email' => 'new@example.test', 'code' => $this->code()])->assertOk();
        $this->assertSame('new@example.test', $this->user->fresh()->email);
        $this->assertSame(0, $this->user->tokens()->count());
    }

    public function test_mail_failure_preserves_previous_code_and_log_mailer_is_rejected(): void
    {
        $this->issue()->assertOk();
        $hash = DB::table('account_security_codes')->value('code_hash');
        $this->travel(61)->seconds();
        Mail::shouldReceive('mailer')->once()->andThrow(new \RuntimeException('test delivery failure'));
        $this->issue()->assertStatus(503);
        $this->assertSame($hash, DB::table('account_security_codes')->value('code_hash'));
        config(['mail.password_reset_mailer' => 'log']);
        $this->issue()->assertStatus(503);
    }

    public function test_current_password_required_and_changes_invalidate_code(): void
    {
        $this->api('/profile/security-code', ['purpose' => 'password', 'current_password' => 'wrong'])->assertUnprocessable();
        Mail::assertNothingSent();
        $this->issue()->assertOk();
        $this->user->forceFill(['password' => Hash::make('different-password')])->save();
        $this->change()->assertUnprocessable();
    }

    public function test_failed_token_revocation_rolls_back_password_and_code_consumption(): void
    {
        $this->issue()->assertOk();
        $failed = false;
        DB::listen(function ($query) use (&$failed) {
            if (! $failed && str_starts_with(strtolower($query->sql), 'delete from "personal_access_tokens"')) {
                $failed = true;
                throw new \RuntimeException('test revoke failure');
            }
        });
        $this->change()->assertStatus(500);
        $this->assertTrue($failed);
        $this->assertTrue(Hash::check('old-test-password', $this->user->fresh()->password));
        $this->assertSame(1, DB::table('account_security_codes')->count());
        $this->assertSame(1, $this->user->tokens()->count());
    }

    public function test_wrong_current_password_requests_are_rate_limited(): void
    {
        for ($i = 0; $i < 6; $i++) {
            $this->api('/profile/security-code', ['purpose' => 'password', 'current_password' => 'wrong'])->assertUnprocessable();
        }
        $this->api('/profile/security-code', ['purpose' => 'password', 'current_password' => 'wrong'])->assertStatus(429);
        Mail::assertNothingSent();
    }

    public function test_old_recovery_grants_and_remember_sessions_are_cleared(): void
    {
        $this->user->forceFill(['remember_token' => 'old-remember-cookie'])->save();
        \Illuminate\Support\Facades\Cache::put('forgot_password_verified:user:'.$this->user->id, true, 900);
        DB::table('password_reset_tokens')->insert(['email' => $this->user->email, 'token' => 'old-grant', 'created_at' => now()]);
        $this->issue()->assertOk();
        $this->change()->assertOk();
        $this->assertNull(\Illuminate\Support\Facades\Cache::get('forgot_password_verified:user:'.$this->user->id));
        $this->assertSame(0, DB::table('password_reset_tokens')->count());
        $this->assertNotSame('old-remember-cookie',$this->user->fresh()->remember_token);
    }
}
