<?php
namespace Tests\Feature;

use App\Models\User;
use App\Http\Services\SmsService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, Http, DB};
use Tests\TestCase;

class LoginCompatibilityTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        $this->assertSame('sqlite', config('database.default'));
        config(['deployment.allow_service_area_reset'=>true]);
        config(['app.key'=>'base64:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=']);
        (require database_path('migrations/0001_01_01_000000_create_users_table.php'))->up();
        Schema::table('users', function (Blueprint $t) {
            $t->string('username')->nullable(); $t->string('phone')->nullable();
            $t->string('role')->default('user'); $t->unsignedInteger('session_price')->nullable();
            $t->boolean('is_psychologist_approved')->default(false);
            $t->boolean('is_banned')->default(false); $t->boolean('is_suspended')->default(false);
            $t->softDeletes();
        });
        (require database_path('migrations/2026_02_03_112259_create_personal_access_tokens_table.php'))->up();
        Schema::create('service_areas', function (Blueprint $t) {
            $t->id(); $t->string('title')->unique(); $t->string('icon')->nullable(); $t->timestamps();
        });
        Schema::create('psychologist_service_area', function (Blueprint $t) {
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('service_area_id')->constrained()->cascadeOnDelete();
            $t->timestamps(); $t->unique(['user_id','service_area_id']);
        });
        foreach (glob(database_path('migrations/2026_10_10_*.php')) as $file) (require $file)->up();
    }
    private function user(array $extra=[]): User
    {
        return User::create(array_merge(['name'=>'Test','email'=>'login@example.test','password'=>'test-only-password'], $extra));
    }
    public function test_login_me_refresh_and_invalid_password(): void
    {
        $this->user();
        $response=$this->postJson('/api/login',['email'=>'login@example.test','password'=>'test-only-password']);
        $response->assertOk()->assertJsonStructure(['user','token','access_token','refresh_token']);
        $this->assertFalse(Schema::hasTable('follows'));
        $this->getJson('/api/me',['Authorization'=>'Bearer '.$response->json('token')])->assertOk();
        $this->postJson('/api/refresh-token',['refresh_token'=>$response->json('refresh_token')])->assertOk()->assertJsonStructure(['access_token']);
        $this->postJson('/api/login',['email'=>'login@example.test','password'=>'incorrect'])->assertUnauthorized();
    }
    public function test_banned_user_cannot_login(): void
    {
        $this->user(['is_banned'=>true]);
        $this->postJson('/api/login',['email'=>'login@example.test','password'=>'test-only-password'])->assertForbidden();
    }

    public function test_refresh_retries_after_a_lost_response_and_extends_inactivity_expiry(): void
    {
        config(['sanctum.refresh_token_ttl_days' => 2]);
        $this->user();
        $login = $this->postJson('/api/login', ['email' => 'login@example.test', 'password' => 'test-only-password'])->assertOk();
        $refresh = $login->json('refresh_token');
        $oldAccess = $login->json('access_token');
        $this->travel(1)->days();

        $first = $this->postJson('/api/refresh-token', ['refresh_token' => $refresh], ['Authorization' => "Bearer $oldAccess"])->assertOk();
        $retry = $this->postJson('/api/refresh-token', ['refresh_token' => $refresh], ['Authorization' => "Bearer $oldAccess"])->assertOk();

        $retry->assertJsonPath('refresh_token', $refresh);
        $this->assertNotSame($first->json('access_token'), $retry->json('access_token'));
        $this->assertGreaterThan($login->json('refresh_token_expires_at'), $retry->json('refresh_token_expires_at'));
        $this->assertDatabaseCount('personal_access_tokens', 3);
        $this->getJson('/api/me', ['Authorization' => 'Bearer '.$retry->json('access_token')])->assertOk();
    }

    public function test_refresh_credential_cannot_access_protected_endpoints_and_expires_when_inactive(): void
    {
        $user = $this->user();
        $refresh = $user->createToken('refresh', ['refresh'], now()->addDay())->plainTextToken;
        $this->getJson('/api/me', ['Authorization' => "Bearer $refresh"])->assertUnauthorized();
        $this->travel(2)->days();
        $this->postJson('/api/refresh-token', ['refresh_token' => $refresh])
            ->assertUnauthorized()->assertJsonPath('code', 'REFRESH_TOKEN_EXPIRED');
    }

    public function test_access_credential_is_rejected_by_refresh_endpoint_without_revoking_it(): void
    {
        $access = $this->user()->createToken('access', ['*'], now()->addDay())->plainTextToken;
        $this->postJson('/api/refresh-token', ['refresh_token' => $access])
            ->assertUnauthorized()->assertJsonPath('code', 'REFRESH_TOKEN_INVALID');
        $this->getJson('/api/me', ['Authorization' => "Bearer $access"])->assertOk();
    }
    public function test_username_login_and_wrong_password(): void
    {
        $user = $this->user(['username' => 'DenizTest']);
        $this->postJson('/api/login', ['identifier' => 'DenizTest', 'password' => 'test-only-password'])
            ->assertOk()->assertJsonPath('user.id', $user->id)->assertJsonStructure(['access_token']);
        $this->postJson('/api/login', ['identifier' => 'DenizTest', 'password' => 'incorrect'])
            ->assertUnauthorized();
    }
    public function test_price_changes_are_recorded(): void
    {
        $user=$this->user(['role'=>'psychologist','session_price'=>1000]);
        $user->update(['session_price'=>1500]);
        $this->assertDatabaseHas('session_price_histories',['user_id'=>$user->id,'old_price'=>1000,'new_price'=>1500]);
    }
    public function test_explicit_working_hours_are_respected(): void
    {
        $user=new User(['available_weekdays'=>[1], 'working_hours_schedule'=>['Pzt'=>['aktif'=>true,'saatler'=>[9,14]]]]);
        $this->assertSame([9,14],$user->workingHoursForDate('2026-10-19'));
        $this->assertSame([],$user->workingHoursForDate('2026-10-20'));
    }
    public function test_all_new_tables_and_catalog_exist(): void
    {
        foreach (['session_price_histories','user_memberships','user_awards','psychologist_tests','psychologist_test_assignments','psychologist_test_questions','psychologist_test_responses'] as $table) $this->assertTrue(Schema::hasTable($table), $table);
        $this->assertSame(75,DB::table('service_areas')->count());
    }
    public function test_sms_response_without_token_does_not_crash(): void
    {
        config(['services.smartmessage.base_url'=>'https://sms.example.test']);
        Http::fake(['*'=>Http::response(['message'=>'not authenticated'],200)]);
        $this->assertNull((new SmsService)->getToken());
    }
    public function test_legacy_password_payload_cannot_bypass_email_code(): void
    {
        $user=$this->user();
        $this->actingAs($user, 'sanctum');
        $payload=['current_password'=>'wrong','password'=>'new-test-password','password_confirmation'=>'new-test-password'];
        $this->postJson('/api/profile/change-password',$payload)->assertUnprocessable();
        $payload['current_password']='test-only-password';
        $this->postJson('/api/profile/change-password',$payload)->assertUnprocessable()->assertJsonValidationErrors(['code', 'new_password']);
        $this->assertTrue(\Illuminate\Support\Facades\Hash::check('test-only-password',$user->fresh()->password));
    }
    public function test_destructive_reset_requires_opt_in(): void
    {
        config(['deployment.allow_service_area_reset'=>false]);
        $this->expectException(\RuntimeException::class);
        (require database_path('migrations/2026_10_10_170000_reset_service_areas_to_catalog.php'))->up();
    }
    public function test_every_registered_controller_action_exists(): void
    {
        foreach (app('router')->getRoutes() as $route) {
            $action=$route->getActionName();
            if (!str_contains($action,'@')) continue;
            [$class,$method]=explode('@',$action,2);
            $this->assertTrue(class_exists($class),$class);
            $this->assertTrue(method_exists($class,$method),$action);
        }
    }
}
