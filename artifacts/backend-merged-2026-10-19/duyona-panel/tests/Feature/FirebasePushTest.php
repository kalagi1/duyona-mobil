<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\UserDeviceToken;
use App\Services\FirebasePushService;
use App\Services\PushCampaignService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FirebasePushTest extends TestCase
{
    private const GOOGLE = 'https://oauth2.googleapis.com/token';
    private const FCM = 'https://fcm.googleapis.com/v1/projects/duyona-7e45f/messages:send';
    private const KEY_PATH = 'push-settings/firebase.encrypted';

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        Storage::fake('local');
        Schema::create('user_device_tokens', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('expo_push_token')->unique();
            $table->string('platform')->nullable();
            $table->string('device_id')->nullable();
            $table->string('app_state')->nullable();
            $table->timestamp('last_active_at')->nullable();
            $table->timestamps();
        });
        Http::preventStrayRequests();
        Http::fake([
            self::GOOGLE => Http::response(['access_token' => 'fake-access-token', 'expires_in' => 3600]),
            self::FCM => fn ($request) => ($request['message']['token'] ?? null) === 'expired'
                ? Http::response(['error' => ['details' => [['errorCode' => 'UNREGISTERED']]]], 404)
                : Http::response(['name' => 'projects/duyona-7e45f/messages/test']),
            'exp.host/*' => Http::response(['data' => [['status' => 'ok', 'id' => 'expo-ticket']]]),
        ]);
    }

    private function account(string $role = 'admin'): User
    {
        return (new User)->forceFill(['id' => 7, 'role' => $role, 'is_banned' => false, 'is_suspended' => false]);
    }

    private function credentials(): array
    {
        openssl_pkey_export(openssl_pkey_new(['private_key_bits' => 2048]), $key);
        return [
            'type' => 'service_account',
            'project_id' => FirebasePushService::PROJECT,
            'client_email' => 'push@duyona-7e45f.iam.gserviceaccount.com',
            'private_key' => $key,
        ];
    }

    public function test_admin_verifies_and_saves_key_encrypted_without_sending_a_notification(): void
    {
        $credentials = $this->credentials();
        $upload = fn (array $data) => UploadedFile::fake()->createWithContent('firebase.json', json_encode($data));
        $this->actingAs($this->account('user'))->post('/cms/push/firebase', ['firebase_key' => $upload($credentials)])
            ->assertForbidden();
        $this->actingAs($this->account())->post('/cms/push/firebase', [
            'firebase_key' => $upload(array_replace($credentials, ['project_id' => 'other-project'])),
        ])->assertSessionHasErrors('firebase_key');
        Http::assertNothingSent();
        $this->post('/cms/push/firebase', ['firebase_key' => $upload($credentials)])
            ->assertSessionHas('firebase_status');

        $saved = Storage::disk('local')->get(self::KEY_PATH);
        $this->assertStringNotContainsString('PRIVATE KEY', $saved);
        Http::assertSent(fn ($request) => $request->url() === self::FCM && $request['validate_only'] === true);
        Http::assertSentCount(2);
    }

    public function test_android_registration_replaces_old_token_and_preserves_presence_and_logout(): void
    {
        Sanctum::actingAs($this->account('user'));
        $registration = ['platform' => 'android', 'device_id' => 'one-device'];
        $this->postJson('/api/devices/register', $registration + ['fcm_push_token' => 'native-old'])->assertConflict();
        $this->postJson('/api/devices/register', $registration + ['expo_push_token' => 'ExpoPushToken[legacy]'])->assertOk();
        app(FirebasePushService::class)->saveCredentials($this->credentials());
        $this->postJson('/api/devices/register', $registration + ['fcm_push_token' => 'native-old'])->assertOk();
        $this->postJson('/api/devices/register', $registration + ['fcm_push_token' => 'native-new'])->assertOk();
        $this->assertSame(['fcm:native-new'], UserDeviceToken::query()->pluck('expo_push_token')->all());

        $this->postJson('/api/devices/presence', ['expo_push_token' => 'fcm:native-new', 'app_state' => 'background'])->assertOk();
        $this->assertSame('background', UserDeviceToken::first()->app_state);
        $this->postJson('/api/devices/unregister', ['expo_push_token' => 'fcm:native-new'])->assertOk();
        $this->assertDatabaseCount('user_device_tokens', 0);
    }

    public function test_campaign_separates_firebase_and_expo_and_removes_an_expired_token(): void
    {
        app(FirebasePushService::class)->saveCredentials($this->credentials());
        foreach (['fcm:current', 'fcm:expired', 'ExpoPushToken[ios]'] as $token) {
            UserDeviceToken::create(['user_id' => 7, 'expo_push_token' => $token]);
        }
        $service = new PushCampaignService(Storage::disk('local')->path('campaigns'));
        $campaign = $service->create(7, (string) Str::uuid(), 'Test', 'Test mesajı', true);
        $result = $service->sendBatch(7, $campaign['id']);
        $this->assertSame(1, $result['counts']['provider']);
        $this->assertSame(1, $result['counts']['accepted']);
        $this->assertSame(1, $result['errors']['UNREGISTERED']);
        $this->assertDatabaseMissing('user_device_tokens', ['expo_push_token' => 'fcm:expired']);
        Http::assertSent(fn ($request) => $request->url() === self::FCM
            && ($request['message']['token'] ?? null) === 'current'
            && json_decode($request['message']['data']['body'], true)['campaign_id'] === $campaign['id']);
        Http::assertSent(fn ($request) => str_contains($request->url(), 'exp.host')
            && array_column($request->data(), 'to') === ['ExpoPushToken[ios]']);
    }
}
