<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,UserDeviceToken};
use App\Services\PushCampaignService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema,Http,File};
use Illuminate\Support\Str;
class PushCampaignTest extends TestCase
{
    private string $directory;
    private PushCampaignService $service;
    protected function setUp(): void {
        parent::setUp();
        config(['app.key'=>'base64:'.base64_encode(str_repeat('t',32))]);
        $this->assertSame(':memory:',config('database.connections.sqlite.database'));
        Schema::create('user_device_tokens',function(Blueprint $t){$t->id();$t->unsignedBigInteger('user_id');$t->string('expo_push_token');$t->string('app_state')->nullable();$t->timestamps();});
        Schema::create('users',function(Blueprint $t){$t->id();$t->string('name');$t->string('email');$t->string('password');$t->string('role');$t->boolean('is_banned')->default(false);$t->boolean('is_suspended')->default(false);$t->softDeletes();$t->timestamps();});
        (require database_path('migrations/2026_10_29_180000_create_notification_preferences_and_dispatches.php'))->up();
        $this->directory=sys_get_temp_dir().'/push-test-'.Str::uuid();
        $this->service=new PushCampaignService($this->directory);
        $this->app->instance(PushCampaignService::class,$this->service);
        Http::preventStrayRequests();
        Http::fake(['*/send'=>function($r){return Http::response(['data'=>array_map(fn($m)=>['status'=>'ok','id'=>$m['to']],$r->data())]);}]);
    }
    protected function tearDown(): void {File::deleteDirectory($this->directory);parent::tearDown();}
    private function user(int $id=1,string $role='admin'): User { $u=new User();$u->forceFill(['id'=>$id,'role'=>$role,'is_banned'=>false,'is_suspended'=>false]);return $u; }
    private function device(int $id,string $token): void {
        if (!User::find($id)) User::forceCreate(['id'=>$id,'name'=>'Test '.$id,'email'=>'device'.$id.'@example.test','password'=>'test-password','role'=>'user']);
        \App\Models\UserNotificationPreference::firstOrCreate(['user_id'=>$id],['marketing_enabled'=>true]);
        UserDeviceToken::create(['user_id'=>$id,'expo_push_token'=>'ExpoPushToken['.$token.']','app_state'=>'active']);}
    private function campaign(bool $test=false): array {return $this->service->create(1,(string)Str::uuid(),'Yeni sürüm','Güncelleyin',$test);}
    public function test_admin_can_log_in_and_logout_using_existing_account(): void {
        $u=User::create(['name'=>'Admin','email'=>'admin@example.test','password'=>bcrypt('test-password'),'role'=>'admin']);
        $this->post('/cms/push/login',['email'=>$u->email,'password'=>'wrong'])->assertSessionHasErrors('email');
        $this->post('/cms/push/login',['email'=>$u->email,'password'=>'test-password'])->assertRedirect(route('push-panel'));
        $this->assertAuthenticatedAs($u);
        $this->post('/cms/push/logout')->assertRedirect(route('push-panel'));$this->assertGuest();Http::assertNothingSent();
    }
    public function test_guest_and_non_admin_cannot_send_and_login_page_renders(): void {
        $this->get('/cms/push')->assertOk()->assertSee('Yönetici');
        $this->postJson('/cms/push/campaigns',[])->assertForbidden();
        $this->actingAs($this->user(2,'user'))->postJson('/cms/push/campaigns',[])->assertForbidden();
        $this->get('/cms/push')->assertForbidden();Http::assertNothingSent();
    }
    public function test_test_audience_does_not_require_all_consent_and_page_renders(): void {
        $this->device(1,'mine');$this->device(2,'other');
        \App\Models\UserNotificationPreference::where('user_id',1)->update(['marketing_enabled'=>false]);
        $this->actingAs($this->user())->get('/cms/push')->assertOk()->assertSee('Önizleme');
        $data=['id'=>(string)Str::uuid(),'title'=>'Başlık','body'=>'Metin','audience'=>'test'];
        $this->postJson('/cms/push/campaigns',$data)->assertOk()->assertJsonPath('total',1);
        Http::assertNothingSent();
        $this->postJson('/cms/push/campaigns/'.$data['id'].'/batch',[])->assertOk()->assertJsonPath('counts.accepted',1);
        Http::assertSent(fn($r)=>count($r->data())===1&&$r[0]['to']==='ExpoPushToken[mine]'&&$r[0]['data']['type']==='app_announcement');
        $data['audience']='all';$data['id']=(string)Str::uuid();
        $this->postJson('/cms/push/campaigns',$data)->assertUnprocessable();
    }
    public function test_batches_are_deduplicated_and_resume_without_resending(): void {
        for($i=0;$i<105;$i++)$this->device(2,'t'.$i);$this->device(3,'t0');
        $s=$this->campaign();$this->assertSame(105,$s['total']);Http::assertNothingSent();
        $s=$this->service->sendBatch(1,$s['id']);$this->assertSame(100,$s['counts']['accepted']);$this->assertSame(5,$s['counts']['pending']);
        $s=(new PushCampaignService($this->directory))->sendBatch(1,$s['id']);$this->assertSame(105,$s['counts']['accepted']);
        $this->service->sendBatch(1,$s['id']);Http::assertSentCount(2);
        $same=$this->service->create(1,$s['id'],'Yeni sürüm','Güncelleyin',false);$this->assertSame($s,$same);
        $this->actingAs($this->user(8))->getJson('/cms/push/campaigns/'.$s['id'])->assertForbidden();
    }
    public function test_network_uncertainty_is_never_automatically_resent(): void {
        $this->device(1,'timeout');Http::swap(new \Illuminate\Http\Client\Factory());Http::preventStrayRequests();Http::fake(['exp.host/*'=>fn()=>throw new \Illuminate\Http\Client\ConnectionException('timeout')]);
        $s=$this->campaign();$s=$this->service->sendBatch(1,$s['id']);$this->assertSame(1,$s['counts']['uncertain']);
        $again=$this->service->sendBatch(1,$s['id']);$this->assertSame($s,$again);
    }
    public function test_receipts_remove_unregistered_device_and_report_provider_acceptance(): void {
        $this->device(1,'ok');$this->device(2,'gone');$s=$this->campaign();$s=$this->service->sendBatch(1,$s['id']);
        Http::fake(['*/getReceipts'=>Http::response(['data'=>['ExpoPushToken[ok]'=>['status'=>'ok'],'ExpoPushToken[gone]'=>['status'=>'error','details'=>['error'=>'DeviceNotRegistered']]]])]);
        $s=$this->service->receipts(1,$s['id']);$this->assertSame(1,$s['counts']['provider']);$this->assertSame(1,$s['counts']['failed']);$this->assertSame(1,UserDeviceToken::count());
    }
    public function test_banned_admin_and_empty_audience_are_rejected(): void {
        $u=$this->user();$u->is_banned=true;$this->actingAs($u)->get('/cms/push')->assertForbidden();
        $this->actingAs($this->user())->postJson('/cms/push/campaigns',['id'=>(string)Str::uuid(),'title'=>'Test','body'=>'Metin','audience'=>'all','confirm_all'=>true])->assertUnprocessable();Http::assertNothingSent();
    }
}
