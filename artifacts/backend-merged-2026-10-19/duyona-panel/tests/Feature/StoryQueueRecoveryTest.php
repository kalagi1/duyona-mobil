<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,Story,StoryUpload,CloseFriend,UserFollow,UserBlock};
use App\Services\ContentModerationService;
use Illuminate\Support\Facades\{Schema,Storage};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
class StoryQueueRecoveryTest extends TestCase {
 protected function setUp(): void {
  parent::setUp();$this->assertSame(':memory:',config('database.connections.sqlite.database'));
  Schema::create('users',function(Blueprint $t){$t->id();foreach(['name','username','profile_image','avatar_url']as$c)$t->string($c)->nullable();$t->boolean('is_private_account')->default(false);$t->softDeletes();$t->timestamps();});
  Schema::create('user_follows',function(Blueprint $t){$t->id();$t->integer('follower_id');$t->integer('followed_id');$t->string('status');$t->timestamps();});
  Schema::create('user_blocks',function(Blueprint $t){$t->id();$t->integer('blocker_id');$t->integer('blocked_user_id');$t->timestamps();});
  Schema::create('close_friends',function(Blueprint $t){$t->id();$t->integer('user_id');$t->integer('friend_id');$t->timestamps();});
  foreach(['2026_03_01_000040_create_stories_table.php','2026_05_05_120000_add_visibility_fields_to_stories_table.php','2026_11_02_180000_add_story_publishing_protocol.php','2026_11_05_210000_add_story_interactions.php','2026_03_26_173000_create_story_reports_table.php']as$file)(require database_path('migrations/'.$file))->up();
  foreach(['story_views','story_likes','story_comments']as$table)Schema::create($table,function(Blueprint $t){$t->id();$t->integer('story_id');$t->integer('user_id');$t->timestamp('liked_at')->nullable();$t->timestamp('viewed_at')->nullable();$t->string('body')->nullable();$t->timestamps();});
  foreach([1,2,3]as$id)User::forceCreate(['id'=>$id,'name'=>'User '.$id,'username'=>'user'.$id]);
  Storage::fake('local');Storage::fake('public');$this->mock(ContentModerationService::class)->shouldReceive('moderate')->andReturn(['blocked'=>false,'reason'=>null]);Sanctum::actingAs(User::find(1));
 }
 private function image(string $key='upload-1'): array {
  return $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>$key,'media'=>UploadedFile::fake()->image('story.jpg',108,192)],['Accept'=>'application/json'])->assertCreated()->json();
 }
 private function body(int $upload,string $key='publish-1',int $index=0,int $total=1,string $audience='public',string $sequence='sequence-1'): array {return ['owner_id'=>1,'upload_id'=>$upload,'client_publish_id'=>$key,'sequence_id'=>$sequence,'sequence_index'=>$index,'sequence_total'=>$total,'audience'=>$audience,'caption'=>'Duyona'];}
 public function test_lost_responses_reconcile_upload_and_publication_without_duplicate_rows():void {
  $u=$this->image('queue-request');$this->getJson('/api/stories/uploads/queue-request')->assertOk()->assertJsonPath('id',$u['id']);
  $body=$this->body($u['id'],'queue-request');$id=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');
  for($i=0;$i<4;$i++){$this->getJson('/api/stories/publications/queue-request')->assertOk()->assertJsonPath('story_id',$id);$this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id);}
  $this->assertDatabaseCount('stories',1);$this->assertDatabaseCount('story_publications',1);$this->assertDatabaseCount('story_uploads',1);
 }
 public function test_expired_upload_and_foreign_session_cannot_publish_or_read_owner_receipts():void {
  $u=$this->image('expired');StoryUpload::find($u['id'])->update(['expires_at'=>now()->subSecond()]);$this->postJson('/api/stories/publish',$this->body($u['id'],'expired'))->assertGone();$this->assertDatabaseCount('stories',0);
  Sanctum::actingAs(User::find(2));$this->getJson('/api/stories/uploads/expired')->assertNotFound();$this->getJson('/api/stories/publications/expired')->assertNotFound();$this->postJson('/api/stories/publish',$this->body($u['id'],'expired'))->assertForbidden();
 }
 public function test_privacy_changed_while_upload_pending_is_enforced_at_publish_and_each_media_read():void {
  $u=$this->image('privacy');User::find(1)->update(['is_private_account'=>true]);$body=$this->body($u['id'],'privacy',0,1,'close_friends');$id=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');
  Sanctum::actingAs(User::find(2));$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();CloseFriend::create(['user_id'=>1,'friend_id'=>2]);$this->get('/api/stories/'.$id.'/media')->assertOk();UserBlock::create(['blocker_id'=>2,'blocked_user_id'=>1]);$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();
  Sanctum::actingAs(User::find(1));$this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id);$this->assertDatabaseCount('stories',1);
 }
}
