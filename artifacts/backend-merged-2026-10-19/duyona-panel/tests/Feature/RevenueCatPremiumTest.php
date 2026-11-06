<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Http, Schema};
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RevenueCatPremiumTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        Schema::create('users', function (Blueprint $table) {
            $table->id(); $table->string('name');
            $table->boolean('is_premium')->default(false);
            $table->timestamp('premium_until')->nullable();
            $table->softDeletes(); $table->timestamps();
        });
        Schema::create('personal_access_tokens', function (Blueprint $table) {
            $table->id(); $table->string('token'); $table->string('tokenable_type'); $table->unsignedBigInteger('tokenable_id');
        });
        User::forceCreate(['id' => 42, 'name' => 'Premium test']);
        Sanctum::actingAs(User::find(42));
        config(['revenuecat.secret_key' => 'server-test-key']);
        Http::preventStrayRequests();
    }

    private function subscriber(array $fields): void
    {
        Http::fake(['api.revenuecat.com/v1/subscribers/42' => Http::response(['subscriber' => $fields])]);
    }

    public function test_verified_subscription_without_entitlement_restores_premium(): void
    {
        $until = now()->addMonth()->startOfSecond()->toISOString();
        $this->subscriber(['entitlements' => [], 'subscriptions' => ['com.duyona.premium.monthly' => ['expires_date' => $until, 'refunded_at' => null]]]);
        $this->postJson('/api/premium/revenuecat/sync', ['app_user_id' => '99', 'is_premium' => true])
            ->assertOk()->assertJsonPath('is_premium', true);
        $this->assertTrue(User::find(42)->is_premium);
        $this->assertEquals($until, User::find(42)->premium_until->toISOString());
        Http::assertSent(fn ($request) => $request->url() === 'https://api.revenuecat.com/v1/subscribers/42' && $request->hasHeader('Authorization', 'Bearer server-test-key'));
    }

    public function test_expired_refunded_unrelated_or_missing_expiry_never_grant_access(): void
    {
        foreach ([
            ['com.duyona.premium.monthly' => ['expires_date' => now()->subSecond()->toISOString()]],
            ['com.duyona.premium.monthly' => ['expires_date' => now()->addMonth()->toISOString(), 'refunded_at' => now()->toISOString()]],
            ['another.product' => ['expires_date' => now()->addMonth()->toISOString()]],
            ['com.duyona.premium.monthly' => ['expires_date' => null]],
        ] as $subscriptions) {
            $this->subscriber(['entitlements' => [], 'subscriptions' => $subscriptions]);
            $this->postJson('/api/premium/revenuecat/sync')->assertOk()->assertJsonPath('is_premium', false);
            $this->assertFalse(User::find(42)->is_premium);
        }
    }

    public function test_existing_entitlement_remains_supported(): void
    {
        $this->subscriber(['entitlements' => ['premium' => ['expires_date' => now()->addYear()->toISOString()]]]);
        $this->postJson('/api/premium/revenuecat/sync')->assertOk()->assertJsonPath('is_premium', true);
    }

    public function test_provider_errors_and_missing_configuration_preserve_existing_access(): void
    {
        User::find(42)->forceFill(['is_premium' => true, 'premium_until' => now()->addMonth()])->save();
        Http::fake(['*' => Http::response([], 401)]);
        $this->postJson('/api/premium/revenuecat/sync')->assertStatus(502);
        $this->assertTrue(User::find(42)->is_premium);
        Http::fake(['*' => Http::response(['unexpected' => true])]);
        $this->postJson('/api/premium/revenuecat/sync')->assertStatus(502);
        $this->assertTrue(User::find(42)->is_premium);
        config(['revenuecat.secret_key' => null, 'services.revenuecat.secret_key' => null]);
        $this->postJson('/api/premium/revenuecat/sync')->assertStatus(503);
        $this->assertTrue(User::find(42)->is_premium);
    }

    public function test_delayed_webhook_uses_current_provider_state_instead_of_event_grant(): void
    {
        config(['revenuecat.webhook_secret' => 'test-webhook']);
        $this->subscriber(['entitlements' => [], 'subscriptions' => []]);
        $this->withHeader('Authorization', 'Bearer test-webhook')
            ->postJson('/api/premium/revenuecat/webhook', ['event' => [
                'type' => 'INITIAL_PURCHASE', 'app_user_id' => '42',
                'expiration_at_ms' => now()->addYear()->getTimestampMs(),
            ]])->assertOk()->assertJsonPath('is_premium', false);
        $this->assertFalse(User::find(42)->is_premium);
    }

    public function test_sync_requires_login_and_webhook_requires_secret(): void
    {
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/premium/revenuecat/sync')->assertUnauthorized();
        config(['revenuecat.webhook_secret' => 'test-webhook']);
        $this->postJson('/api/premium/revenuecat/webhook', ['event' => ['type' => 'TEST']])->assertUnauthorized();
        $this->withHeader('Authorization', 'Bearer test-webhook')->postJson('/api/premium/revenuecat/webhook', ['event' => ['type' => 'TEST']])->assertOk();
    }
}
