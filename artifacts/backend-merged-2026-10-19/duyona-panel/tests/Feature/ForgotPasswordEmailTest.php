<?php

namespace Tests\Feature;

use App\Mail\PasswordResetCode;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class ForgotPasswordEmailTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        config(['app.key' => 'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users', function (Blueprint $table) { $table->softDeletes(); });
    }

    private function user(): User
    {
        return User::create(['name' => 'Test', 'email' => 'reset@example.test', 'password' => 'test-only-password']);
    }

    public function test_reset_uses_smtp_even_when_global_mail_is_logged(): void
    {
        $user = $this->user();
        config(['mail.default' => 'log']);
        $this->assertSame('smtp', config('mail.password_reset_mailer'));
        Mail::fake();
        $this->postJson('/api/forgot-password/request', ['method' => 'email', 'email' => $user->email])
            ->assertOk()->assertJsonPath('method', 'email');
        $code = Cache::get('forgot_password_code:user:'.$user->id);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        Mail::assertSent(PasswordResetCode::class, fn ($mail) => $mail->hasTo($user->email) && $mail->code === $code && $mail->mailer === 'smtp');
        $this->postJson('/api/forgot-password/verify', ['method' => 'email', 'email' => $user->email, 'code' => $code])->assertOk();
    }

    public function test_smtp_failure_returns_error_and_preserves_previous_code(): void
    {
        $user = $this->user();
        Cache::put('forgot_password_code:user:'.$user->id, '123456', 600);
        Mail::shouldReceive('mailer')->once()->with('smtp')->andThrow(new \RuntimeException('Test delivery failure'));
        $this->postJson('/api/forgot-password/request', ['method' => 'email', 'email' => $user->email])
            ->assertStatus(503)->assertJsonPath('message', 'E-posta gönderilemedi. Lütfen daha sonra tekrar deneyin.');
        $this->assertSame('123456', Cache::get('forgot_password_code:user:'.$user->id));
    }

    public function test_email_only_requests_can_complete_password_recovery(): void
    {
        $user = $this->user();
        $identity = ['email' => $user->email];
        Mail::fake();

        $this->postJson('/api/forgot-password/request', $identity)
            ->assertOk()->assertJsonPath('method', 'email');
        Mail::assertSent(PasswordResetCode::class, fn ($mail) => $mail->hasTo($user->email));

        $password = ['password' => 'new-test-password', 'password_confirmation' => 'new-test-password'];
        $this->postJson('/api/forgot-password/reset', $identity + $password)->assertUnprocessable();
        $code = Cache::get('forgot_password_code:user:'.$user->id);
        $this->postJson('/api/forgot-password/verify', $identity + ['code' => $code])->assertOk();
        $this->postJson('/api/forgot-password/reset', $identity + $password)->assertOk();

        $this->assertTrue(Hash::check($password['password'], $user->fresh()->password));
        $this->assertNull(Cache::get('forgot_password_code:user:'.$user->id));
        $this->assertNull(Cache::get('forgot_password_verified:user:'.$user->id));
    }

    public function test_non_delivery_mailers_cannot_report_success(): void
    {
        $user = $this->user();
        Mail::fake();
        foreach (['log', 'array', 'failover', 'roundrobin'] as $mailer) {
            config(['mail.password_reset_mailer' => $mailer]);
            $this->postJson('/api/forgot-password/request', ['method' => 'email', 'email' => $user->email])->assertStatus(503);
        }
        Mail::assertNothingSent();
        $this->assertNull(Cache::get('forgot_password_code:user:'.$user->id));
    }

    public function test_email_template_renders_the_code(): void
    {
        $html = (new PasswordResetCode('Test', '123456'))->render();
        $this->assertStringContainsString('123456', $html);
        $this->assertStringContainsString('10 dakika', $html);
    }
}
