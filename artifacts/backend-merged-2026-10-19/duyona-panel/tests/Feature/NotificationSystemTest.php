<?php

namespace Tests\Feature;

use App\Models\NotificationDispatch;
use App\Models\User;
use App\Services\NotificationPolicyService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class NotificationSystemTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('user');
            $table->boolean('is_banned')->default(false);
            $table->boolean('is_suspended')->default(false);
        });
        (require database_path('migrations/2026_10_29_180000_create_notification_preferences_and_dispatches.php'))->up();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_preferences_default_web_info_off_and_sync_to_account(): void
    {
        $user=User::create(['name'=>'pref','email'=>'pref@example.test','password'=>'secret']);
        $this->actingAs($user,'sanctum')->getJson('/api/notification-preferences')
            ->assertOk()->assertJsonPath('messages_enabled',true)->assertJsonPath('web_info_enabled',false);
        $this->putJson('/api/notification-preferences',[
            'marketing_enabled'=>true,'marketing_frequency'=>'low','web_info_enabled'=>true,'timezone'=>'Europe/Istanbul',
        ])->assertOk()->assertJsonPath('marketing_frequency','low')->assertJsonPath('web_info_enabled',true);
    }

    public function test_dedupe_and_marketing_limits_are_enforced(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-10-29 12:00:00','Europe/Istanbul'));
        $user=User::create(['name'=>'policy','email'=>'policy@example.test','password'=>'secret']);
        $this->actingAs($user,'sanctum')->putJson('/api/notification-preferences',[
            'marketing_enabled'=>true,'marketing_frequency'=>'balanced','web_info_enabled'=>true,'timezone'=>'Europe/Istanbul',
        ])->assertOk();
        $policy=app(NotificationPolicyService::class);
        $this->assertTrue($policy->allows($user->id,'marketing','first'));
        $policy->record($user->id,'marketing','first');
        $this->assertFalse($policy->allows($user->id,'marketing','first'));
        NotificationDispatch::query()->where('user_id',$user->id)->delete();
        foreach(range(1,5) as $i) NotificationDispatch::create(['user_id'=>$user->id,'category'=>'marketing','dedupe_key'=>'old-'.$i,'created_at'=>now()->subHours(7*$i)]);
        $this->assertFalse($policy->allows($user->id,'marketing','sixth'));
    }
}
