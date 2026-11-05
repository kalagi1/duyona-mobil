<?php
namespace Tests\Feature;
use App\Models\{User,Story,StoryLike,UserNotification,NotificationDispatch,UserBlock,CloseFriend,DirectConversation,DirectConversationParticipant,DirectMessage,UserNotificationPreference};
use App\Services\{StoryNotifications,NotificationRealtime};
use Illuminate\Support\Facades\{Schema,DB,Http,Queue};
use Illuminate\Database\Schema\Blueprint;
use Laravel\Sanctum\Sanctum;
class StoryNotificationsTest extends \Tests\TestCase {
 protected function setUp():void {
  parent::setUp();$this->assertSame(':memory:',config('database.connections.sqlite.database'));
  Schema::create('users',function(Blueprint $t){$t->id();foreach(['name','username','profile_image','avatar_url','role']as$c)$t->string($c)->nullable();$t->boolean('is_private_account')->default(false);$t->softDeletes();$t->timestamps();});
  foreach(['user_blocks'=>['blocker_id','blocked_user_id'],'user_follows'=>['follower_id','followed_id'],'close_friends'=>['user_id','friend_id']]as$name=>$columns)Schema::create($name,function(Blueprint $t)use($columns){$t->id();foreach($columns as$c)$t->integer($c);$t->string('status')->default('accepted');$t->timestamps();});
  foreach(['2026_03_01_000040_create_stories_table.php','2026_05_05_120000_add_visibility_fields_to_stories_table.php','2026_11_02_180000_add_story_publishing_protocol.php','2026_11_05_210000_add_story_interactions.php','2026_03_07_150000_create_direct_messages_tables.php','2026_04_04_180000_add_attachment_fields_to_direct_messages_table.php','2026_04_04_190000_add_hidden_at_to_direct_conversation_participants_table.php','2026_10_12_150000_add_reply_and_delete_to_direct_messages_table.php','2026_11_01_150000_add_groups_to_direct_conversations.php','2026_11_01_190000_add_is_muted_to_direct_conversation_participants.php','2026_02_07_000004_create_user_notifications_table.php','2026_10_29_180000_create_notification_preferences_and_dispatches.php','2026_11_05_235700_add_story_notification_delivery.php','0001_01_01_000002_create_jobs_table.php']as$f)(require database_path('migrations/'.$f))->up();
  foreach(['story_likes','story_views','story_comments']as$name)Schema::create($name,function(Blueprint $t){$t->id();$t->integer('story_id');$t->integer('user_id');$t->timestamp('liked_at')->nullable();$t->timestamps();});
  Schema::create('user_device_tokens',function(Blueprint $t){$t->id();$t->integer('user_id');$t->string('expo_push_token');$t->string('app_state')->nullable();$t->timestamp('last_active_at')->nullable();$t->timestamps();});
  foreach([1,2,3]as$id)User::forceCreate(['id'=>$id,'name'=>'User '.$id,'username'=>'u'.$id]);
  Http::fake();Queue::fake();Sanctum::actingAs(User::find(2));
 }
 private function story():Story{return Story::create(['user_id'=>1,'media_path'=>'test.jpg','media_type'=>'image','expires_at'=>now()->addDay()]);}
 private function like(Story $s):NotificationDispatch {StoryLike::create(['story_id'=>$s->id,'user_id'=>2,'liked_at'=>now()]);app(StoryNotifications::class)->enqueue($s,'like',2,1,'like');return NotificationDispatch::firstOrFail();}
 public function test_durable_inbox_idempotency_preferences_and_push_data_are_private():void {
  $s=$this->story();$row=$this->like($s);$this->assertDatabaseCount('user_notifications',0);
  DB::table('user_device_tokens')->insert(['user_id'=>1,'expo_push_token'=>'ExponentPushToken[test]','app_state'=>'background']);
  app(StoryNotifications::class)->deliver($row->id);app(StoryNotifications::class)->deliver($row->id);app(StoryNotifications::class)->enqueue($s,'like',2,1,'like');
  $this->assertDatabaseCount('user_notifications',1);$this->assertSame('sent',$row->fresh()->status);$this->assertSame(1,NotificationDispatch::where('source_type','story')->count());
  Http::assertSent(function($r){if(!str_contains($r->url(),'exp.host'))return false;$data=$r[0]['data'];return $data['type']==='story_notification'&&!isset($data['story_id'])&&!isset($data['actor_id']);});
  Sanctum::actingAs(User::find(1));$this->getJson('/api/notifications/unread-count')->assertJsonPath('unread_count',1);$id=UserNotification::first()->id;
  $this->getJson('/api/notifications/'.$id)->assertJsonPath('data.type','story_like')->assertJsonMissingPath('data.event');$this->postJson('/api/notifications/'.$id.'/read')->assertOk();$this->getJson('/api/notifications/unread-count')->assertJsonPath('unread_count',0);
  Sanctum::actingAs(User::find(3));$this->getJson('/api/notifications/'.$id)->assertNotFound();$this->postJson('/api/notifications/'.$id.'/read')->assertForbidden();
 }
 public function test_close_friends_mentions_self_blocks_and_revoked_access_fail_closed():void {
  $s=$this->story();$s->update(['audience'=>'close_friends','close_friends_only'=>true,'interactions'=>['version'=>1,'items'=>[['kind'=>'sticker','content'=>['kind'=>'mention','userId'=>'2']],['kind'=>'text','mentions'=>[['userId'=>'2'],['userId'=>'1']]]]]]);
  app(StoryNotifications::class)->mentions($s);$this->assertDatabaseCount('notification_dispatches',0);
  CloseFriend::create(['user_id'=>1,'friend_id'=>2]);app(StoryNotifications::class)->mentions($s);app(StoryNotifications::class)->mentions($s);$this->assertDatabaseCount('notification_dispatches',1);
  $row=NotificationDispatch::first();app(StoryNotifications::class)->deliver($row->id);$this->assertDatabaseCount('user_notifications',1);
  CloseFriend::query()->delete();$this->getJson('/api/notifications')->assertExactJson([]);
  UserBlock::create(['blocker_id'=>2,'blocked_user_id'=>1]);$this->getJson('/api/notifications')->assertExactJson([]);
 }
 public function test_expired_story_is_redacted_and_suppressed_at_send_time():void {
  $s=$this->story();$row=$this->like($s);$s->update(['expires_at'=>now()->subSecond()]);app(StoryNotifications::class)->deliver($row->id);$this->assertDatabaseCount('user_notifications',0);
  $s->update(['expires_at'=>now()->addHour()]);$row->refresh()->update(['status'=>'pending']);app(StoryNotifications::class)->deliver($row->id);$this->assertDatabaseCount('user_notifications',1);$s->delete();Sanctum::actingAs(User::find(1));
  $this->getJson('/api/notifications')->assertJsonPath('0.data.type','story_unavailable')->assertJsonMissingPath('0.data.actor_id')->assertJsonMissingPath('0.data.story_id');
 }
 public function test_preferences_and_muted_dm_suppress_events_and_dm_retry_is_idempotent():void {
  $s=$this->story();$conversation=DirectConversation::create(['is_request'=>false,'is_group'=>false]);
  foreach([1,2]as$id)DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$id,'is_muted'=>$id===1]);
  $url='/api/messages/conversations/'.$conversation->id.'/messages';$payload=['story_id'=>$s->id,'client_message_id'=>'reply-1','message'=>'Hello'];
  $id=$this->postJson($url,$payload)->assertCreated()->json('id');$this->postJson($url,$payload)->assertOk()->assertJsonPath('id',$id);$this->assertDatabaseCount('direct_messages',1);$this->assertDatabaseCount('notification_dispatches',0);
  $this->postJson($url,[...$payload,'message'=>'Changed'])->assertConflict();
  DirectConversationParticipant::where('user_id',1)->update(['is_muted'=>false]);$payload['client_message_id']='reply-2';$this->postJson($url,$payload)->assertCreated();$row=NotificationDispatch::firstOrFail();app(StoryNotifications::class)->deliver($row->id);
  Sanctum::actingAs(User::find(1));$this->getJson('/api/notifications')->assertJsonPath('0.data.type','story_reply')->assertJsonPath('0.data.conversation_id',$conversation->id);
  $s->delete();$this->getJson('/api/notifications')->assertJsonPath('0.data.type','story_reply');
  UserNotificationPreference::create(['user_id'=>1,'push_enabled'=>true,'messages_enabled'=>false]);$this->getJson('/api/notifications')->assertExactJson([]);
 }
 public function test_transaction_rollback_creates_no_outbox_and_dispatch_failure_leaves_the_business_event():void {
  $s=$this->story();DB::beginTransaction();$this->like($s);DB::rollBack();$this->assertDatabaseCount('notification_dispatches',0);
  $row=$this->like($s);$this->mock(NotificationRealtime::class)->shouldReceive('changed')->andThrow(new \RuntimeException('offline'));
  try{app(StoryNotifications::class)->deliver($row->id);}catch(\RuntimeException){}
  $this->assertDatabaseCount('story_likes',1);$this->assertDatabaseCount('user_notifications',1);$this->assertSame('pending',$row->fresh()->status);
 }
}
