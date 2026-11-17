<?php
namespace Tests\Feature;

use Tests\TestCase;
use App\Http\Controllers\Api\DirectMessageController;
use App\Models\UserDeviceToken;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, Http};

class DirectMessageForegroundPushTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        Schema::create('user_device_tokens', function (Blueprint $table) {
            $table->id(); $table->unsignedBigInteger('user_id');
            $table->string('expo_push_token'); $table->string('app_state')->nullable();
            $table->timestamp('last_active_at')->nullable(); $table->timestamps();
        });
        Http::fake(['exp.host/*' => Http::response(['data'=>[]], 200)]);
    }
    private function device(string $token, ?string $state, int $userId = 1): UserDeviceToken
    {
        return UserDeviceToken::create(['user_id'=>$userId, 'expo_push_token'=>$token,
            'app_state'=>$state, 'last_active_at'=>now()->subHours(3)]);
    }
    private function send(): void
    {
        $method = new \ReflectionMethod(DirectMessageController::class, 'sendPushToUser');
        $method->invoke(app(DirectMessageController::class), 1, 'Yeni mesaj', 'Merhaba', ['type'=>'direct_message']);
    }
    public function test_foreground_device_stays_quiet_even_during_a_long_chat(): void
    {
        $this->device('ExponentPushToken[active]', 'active');
        $this->send(); Http::assertNothingSent();
    }
    public function test_background_transition_restores_push_without_a_new_build(): void
    {
        $device=$this->device('ExponentPushToken[test]', 'active');
        $this->send(); Http::assertNothingSent();
        $device->update(['app_state'=>'background']);
        $this->send();
        Http::assertSentCount(1);
        Http::assertSent(fn ($r) => $r[0]['to'] === 'ExponentPushToken[test]' && $r[0]['data']['type'] === 'direct_message');
    }
    public function test_only_eligible_recipient_devices_receive_push(): void
    {
        $this->device('ExpoPushToken[active]', 'active'); $this->device('ExpoPushToken[background]', 'background');
        $this->device('ExpoPushToken[inactive]', 'inactive'); $this->device('ExpoPushToken[unknown]', null);
        $this->device('ExpoPushToken[another-user]', 'background', 2);
        $this->send();
        Http::assertSentCount(1);
        Http::assertSent(function ($request) {
            $tokens=array_column($request->data(),'to'); sort($tokens);
            return $tokens === ['ExpoPushToken[background]','ExpoPushToken[inactive]','ExpoPushToken[unknown]'];
        });
    }
}
