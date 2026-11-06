<?php
namespace Tests\Feature;
use App\Models\{User,Story,StoryReport,UserBlock};
use Illuminate\Support\Facades\Schema;
use Illuminate\Database\Schema\Blueprint;
use Laravel\Sanctum\Sanctum;
class StorySafetyTest extends StoryPublishingTest {
 protected function setUp():void {parent::setUp();(require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();Schema::table('users',fn(Blueprint $t)=>$t->string('role')->default('user'));}
 private function story():Story{return Story::create(['user_id'=>2,'media_type'=>'image','media_path'=>'x','expires_at'=>now()->addDay()]);}
 public function test_safety_private_idempotent_report_and_admin_removal_audit():void {
  $s=$this->story();for($i=0;$i<2;$i++)$this->postJson('/api/stories/'.$s->id.'/report',['reason'=>'Nefret söylemi'])->assertExactJson(['status'=>'ok']);$this->assertDatabaseCount('story_reports',1);$report=StoryReport::first();
  $this->getJson('/api/admin/reports/stories')->assertForbidden();$url='/api/admin/reports/stories/'.$report->id.'/resolve';$this->postJson($url,['action'=>'remove','note'=>'x'])->assertForbidden();
  User::find(3)->forceFill(['role'=>'admin'])->save();Sanctum::actingAs(User::find(3));$this->getJson('/api/admin/reports/stories')->assertOk();
  $this->postJson($url,['action'=>'review','note'=>'İnceleniyor'])->assertJsonPath('status','reviewing');$this->postJson($url,['action'=>'remove','note'=>'İhlal'])->assertJsonPath('status','accepted');$this->assertCount(2,json_decode($report->fresh()->action_history,true));$this->assertDatabaseHas('stories',['id'=>$s->id]);$this->postJson($url,['action'=>'reject','note'=>'again'])->assertConflict();
  Sanctum::actingAs(User::find(1));$this->getJson('/api/stories')->assertExactJson([]);$this->get('/api/stories/'.$s->id.'/media')->assertForbidden();
 }
 public function test_safety_separate_mute_hide_and_hide_from_and_interaction_denial():void {
  $s=$this->story();$url='/api/users/2/story-controls';$this->putJson($url,['muted'=>true])->assertJsonPath('muted',true);$this->getJson('/api/stories')->assertJsonPath('0.muted',true);
  $this->putJson($url,['hidden'=>true])->assertOk();$this->getJson('/api/stories')->assertExactJson([]);$this->getJson('/api/stories/'.$s->id.'/media')->assertForbidden();$this->putJson($url,['hidden'=>false,'muted'=>false])->assertOk();$this->getJson('/api/stories')->assertJsonPath('0.user.id',2);
  Sanctum::actingAs(User::find(2));$this->putJson('/api/users/1/story-controls',['hide_from'=>true])->assertOk();Sanctum::actingAs(User::find(1));$this->getJson('/api/stories')->assertExactJson([]);foreach(['like','seen','report']as$action)$this->postJson('/api/stories/'.$s->id.'/'.$action,['reason'=>'spam'])->assertForbidden();$this->get('/api/stories/'.$s->id.'/media')->assertForbidden();
 }
 public function test_safety_replies_and_account_isolation():void {
  $s=$this->story();Sanctum::actingAs(User::find(2));$this->putJson('/api/users/2/story-controls',['replies_disabled'=>true])->assertOk();$this->putJson('/api/users/2/story-controls',['muted'=>true])->assertUnprocessable();Sanctum::actingAs(User::find(1));$this->getJson('/api/stories')->assertJsonPath('0.items.0.replies_allowed',false);$this->assertFalse(app(\App\Services\StoryAccess::class)->canReply(1,$s));$this->getJson('/api/users/2/story-controls')->assertJsonPath('replies_disabled',false);
 }
 public function test_safety_future_overlong_expired_and_blocked_media():void {
  $s=$this->story();$access=app(\App\Services\StoryAccess::class);foreach([now()->addMinute(),now()->subHours(25)]as$created){$s->forceFill(['created_at'=>$created])->save();$this->assertFalse($access->canView(1,$s));$this->getJson('/api/stories')->assertExactJson([]);}
  $s->forceFill(['created_at'=>now(),'expires_at'=>now()->subSecond()])->save();$this->assertFalse($access->canView(1,$s));$s->forceFill(['expires_at'=>now()->addDay()])->save();UserBlock::create(['blocker_id'=>2,'blocked_user_id'=>1]);$this->assertFalse($access->canView(1,$s));
 }
 public function test_safety_admin_can_review_private_report_media_and_remove_reshared_copies():void {
  $s=$this->story();
  \Illuminate\Support\Facades\Storage::disk('local')->put('story-media/evidence.jpg','reviewable');
  $s->update(['media_disk'=>'local','media_storage_path'=>'story-media/evidence.jpg']);
  $copy=$s->replicate();$copy->save();
  $this->postJson("/api/stories/{$s->id}/report",['reason'=>'Spam'])->assertOk();
  $report=StoryReport::firstOrFail();
  $url="/api/admin/reports/stories/{$report->id}";
  $this->getJson("$url/media")->assertForbidden();
  User::find(3)->forceFill(['role'=>'admin'])->save();
  Sanctum::actingAs(User::find(3));
  $this->get("$url/media")->assertOk()->assertHeader('X-Content-Type-Options','nosniff');
  $this->postJson("$url/resolve",['action'=>'remove','note'=>'İhlal'])->assertOk();
  $this->getJson("$url/media")->assertNotFound();
  Sanctum::actingAs(User::find(1));
  $this->getJson("/api/stories/{$copy->id}/media")->assertForbidden();
 }

 public function test_safety_interactive_animation_metadata_is_validated_and_retained():void {
  $payload=['version'=>1,'items'=>[[
   'id'=>'animated-mention','kind'=>'sticker','width'=>.4,'height'=>.1,
   'transform'=>['x'=>.5,'y'=>.5,'scale'=>1,'rotation'=>0],
   'content'=>['kind'=>'mention','userId'=>'2','label'=>'user2'],
   'animation'=>['enter'=>'slide','exit'=>'fade','startMs'=>500,'endMs'=>2500],
  ]]];
  $result=app(\App\Services\StoryInteractions::class)->validate($payload);
  $this->assertSame(500.0,$result['items'][0]['animation']['startMs']);
  $payload['items'][0]['animation']['endMs']=300;
  try {
   app(\App\Services\StoryInteractions::class)->validate($payload);
   $this->fail('Invalid animation range was accepted.');
  } catch (\Illuminate\Validation\ValidationException $exception) {
   $this->assertArrayHasKey('interactions.items.0.animation.endMs',$exception->errors());
  }
 }

}
