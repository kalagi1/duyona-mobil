<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,Story,StoryUpload,StoryWidgetResponse,CloseFriend,UserFollow,UserBlock};
use App\Services\ContentModerationService;
use Illuminate\Support\Facades\{Schema,Storage};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
class StoryWidgetsTest extends TestCase {
 protected function setUp(): void {
  parent::setUp();$this->assertSame(':memory:',config('database.connections.sqlite.database'));
  Schema::create('users',function(Blueprint $t){$t->id();foreach(['name','username','profile_image','avatar_url']as$c)$t->string($c)->nullable();$t->boolean('is_private_account')->default(false);$t->softDeletes();$t->timestamps();});
  Schema::create('user_follows',function(Blueprint $t){$t->id();$t->integer('follower_id');$t->integer('followed_id');$t->string('status');$t->timestamps();});
  Schema::create('user_blocks',function(Blueprint $t){$t->id();$t->integer('blocker_id');$t->integer('blocked_user_id');$t->timestamps();});
  Schema::create('close_friends',function(Blueprint $t){$t->id();$t->integer('user_id');$t->integer('friend_id');$t->timestamps();});
  foreach(['2026_03_01_000040_create_stories_table.php','2026_05_05_120000_add_visibility_fields_to_stories_table.php','2026_11_02_180000_add_story_publishing_protocol.php','2026_11_05_210000_add_story_interactions.php','2026_11_05_230000_create_story_widget_responses.php','2026_03_26_173000_create_story_reports_table.php']as$file)(require database_path('migrations/'.$file))->up();
  foreach(['story_views','story_likes','story_comments']as$table)Schema::create($table,function(Blueprint $t){$t->id();$t->integer('story_id');$t->integer('user_id');$t->timestamp('liked_at')->nullable();$t->timestamp('viewed_at')->nullable();$t->string('body')->nullable();$t->timestamps();});
  foreach([1,2,3]as$id)User::forceCreate(['id'=>$id,'name'=>'User '.$id,'username'=>'user'.$id]);
  Storage::fake('local');Storage::fake('public');$this->mock(ContentModerationService::class)->shouldReceive('moderate')->andReturn(['blocked'=>false,'reason'=>null]);Sanctum::actingAs(User::find(1));
 }
 private function content(string $kind='poll'): array {
  $c=['kind'=>$kind,'label'=>'Duyona','tone'=>'paper'];return match($kind){'poll'=>[...$c,'options'=>[['id'=>'a','label'=>'Evet'],['id'=>'b','label'=>'Hayır']]],'slider'=>[...$c,'emoji'=>'❤️'],'countdown'=>[...$c,'endsAt'=>now()->addHour()->format('Y-m-d\TH:i:s.v\Z')],default=>$c};
 }
 private function item(string $id='widget-1',string $kind='poll'): array{return ['id'=>$id,'kind'=>'sticker','width'=>.74,'height'=>.3,'transform'=>['x'=>.5,'y'=>.5,'scale'=>1,'rotation'=>0],'content'=>$this->content($kind)];}
 private function story(string $kind='poll'): Story{return Story::create(['user_id'=>1,'media_path'=>'test.jpg','media_type'=>'image','expires_at'=>now()->addDay(),'interactions'=>['version'=>1,'items'=>[$this->item('widget-1',$kind),$this->item('other')]]]);}
 private function url(Story $s,string $id='widget-1'): string{return '/api/stories/'.$s->id.'/stickers/'.$id;}
 public function test_real_upload_publishes_all_widgets_and_validates_options_dates_and_emoji(): void {
  $u=$this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'widgets','media'=>UploadedFile::fake()->image('story.jpg',108,192)],['Accept'=>'application/json'])->assertCreated()->json('id');
  $items=array_map(fn($kind)=>$this->item($kind,$kind),['poll','question','slider','countdown']);
  $this->postJson('/api/stories/publish',['owner_id'=>1,'upload_id'=>$u,'client_publish_id'=>'widgets','sequence_id'=>'widgets','sequence_index'=>0,'sequence_total'=>1,'audience'=>'public','interactions'=>['version'=>1,'items'=>$items]])->assertCreated();
  $this->getJson('/api/stories/publishing-capabilities')->assertJsonPath('widgets_version',1);$this->assertEquals($items,Story::first()->interactions['items']);
  foreach([[...$this->content(),'options'=>[['id'=>'a','label'=>'one']]],[...$this->content(),'options'=>[['id'=>'a','label'=>'one'],['id'=>'a','label'=>'two']]],[...$this->content(),'label'=>str_repeat('😀',61)],[...$this->content(),'tone'=>'invalid'],[...$this->content('countdown'),'endsAt'=>'invalid'],[...$this->content('slider'),'emoji'=>'letters']]as$c){try{app(\App\Services\StoryInteractions::class)->validate(['version'=>1,'items'=>[[...$this->item(),'content'=>$c]]]);$this->fail('Invalid widget accepted');}catch(\Illuminate\Validation\ValidationException|\Symfony\Component\HttpKernel\Exception\HttpException $e){$this->assertTrue(true);}}
 }
 public function test_poll_idempotency_independent_stickers_and_owner_only_results(): void {
  $s=$this->story();$url=$this->url($s);Sanctum::actingAs(User::find(2));$this->getJson($url)->assertOk()->assertJsonPath('count',null)->assertJsonPath('can_respond',true);
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertCreated()->assertJsonPath('options.a',1);$this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertOk();$this->putJson($url.'/answer',['answer'=>['optionId'=>'b']])->assertConflict();$this->assertDatabaseCount('story_widget_responses',1);
  $this->getJson($url.'?results=1&owner_id=1')->assertForbidden();$this->putJson($this->url($s,'other').'/answer',['answer'=>['optionId'=>'b']])->assertCreated();$this->assertDatabaseCount('story_widget_responses',2);
  Sanctum::actingAs(User::find(3));$this->getJson($url)->assertJsonPath('mine',null)->assertJsonPath('count',null)->assertJsonMissingPath('responses');
  Sanctum::actingAs(User::find(1));$this->getJson($url.'?results=1')->assertJsonPath('count',1)->assertJsonPath('responses.0.user.id',2);$this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertCreated()->assertJsonPath('mine.optionId','a')->assertJsonPath('can_respond',false)->assertJsonPath('count',2);
 }
 public function test_questions_are_private_one_per_user_and_close_after_expiry(): void {
  $s=$this->story('question');$url=$this->url($s);Sanctum::actingAs(User::find(2));$this->putJson($url.'/answer',['answer'=>['text'=>'Merhaba']])->assertCreated();$this->putJson($url.'/answer',['answer'=>['text'=>'Merhaba']])->assertOk();$this->putJson($url.'/answer',['answer'=>['text'=>'Other']])->assertConflict();
  Sanctum::actingAs(User::find(3));$this->getJson($url)->assertJsonMissingPath('responses')->assertJsonPath('count',null);$this->getJson($url.'?results=1')->assertForbidden();
  Sanctum::actingAs(User::find(1));$this->getJson($url.'?results=1')->assertJsonPath('responses.0.answer.text','Merhaba');$s->update(['expires_at'=>now()->subSecond()]);$this->getJson($url.'?results=1')->assertOk()->assertJsonPath('active',false);
  Sanctum::actingAs(User::find(2));$this->putJson($url.'/answer',['answer'=>['text'=>'Merhaba']])->assertGone();$this->getJson($url)->assertForbidden();$this->assertDatabaseCount('story_widget_responses',1);
 }
 public function test_slider_aggregates_values_and_rejects_invalid_payloads(): void {
  $s=$this->story('slider');$url=$this->url($s);Sanctum::actingAs(User::find(2));foreach([['value'=>1.01],['value'=>-.01],['value'=>.4,'user_id'=>1]]as$a)$this->putJson($url.'/answer',['answer'=>$a])->assertUnprocessable();
  $this->putJson($url.'/answer',['answer'=>['value'=>.25]])->assertCreated();$this->putJson($url.'/answer',['answer'=>['value'=>.25]])->assertOk();Sanctum::actingAs(User::find(3));$this->putJson($url.'/answer',['answer'=>['value'=>.75]])->assertCreated()->assertJsonPath('count',2);Sanctum::actingAs(User::find(1));$this->assertEquals(.5,$this->getJson($url)->json('average'));
 }
 public function test_privacy_blocks_and_close_friends_rechecked_before_every_write(): void {
  $s=$this->story();$url=$this->url($s);User::find(1)->update(['is_private_account'=>true]);Sanctum::actingAs(User::find(2));$this->getJson($url)->assertForbidden();$this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertForbidden();
  UserFollow::create(['follower_id'=>2,'followed_id'=>1,'status'=>'accepted']);$this->getJson($url)->assertOk();$block=UserBlock::create(['blocker_id'=>1,'blocked_user_id'=>2]);$this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertForbidden();$block->delete();
  $s->update(['audience'=>'close_friends','close_friends_only'=>true]);$this->getJson($url)->assertForbidden();$friend=CloseFriend::create(['user_id'=>1,'friend_id'=>2]);$this->getJson($url)->assertOk();$friend->delete();$this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertForbidden();$this->assertDatabaseCount('story_widget_responses',0);
 }
 public function test_24_hour_ceiling_deleted_story_and_countdown_never_accept_new_responses(): void {
  $s=$this->story('countdown');$url=$this->url($s);Sanctum::actingAs(User::find(2));$this->getJson($url)->assertJsonPath('can_respond',false);$this->putJson($url.'/answer',['answer'=>['value'=>1]])->assertUnprocessable();$s->forceFill(['created_at'=>now()->subDay()->subSecond(),'expires_at'=>now()->addDay()])->save();$this->putJson($url.'/answer',['answer'=>['value'=>1]])->assertGone();$s->delete();$this->getJson($url)->assertNotFound();$this->assertDatabaseCount('story_widget_responses',0);
 }
 public function test_owner_response_pages_are_bounded_and_unknown_stickers_cannot_receive_answers(): void {
  $s=$this->story('question');for($id=4;$id<=54;$id++){User::forceCreate(['id'=>$id,'name'=>'Test '.$id,'username'=>'test'.$id]);StoryWidgetResponse::create(['story_id'=>$s->id,'sticker_id'=>'widget-1','user_id'=>$id,'kind'=>'question','answer_text'=>'Yanıt '.$id]);}
  $page=$this->getJson($this->url($s).'?results=1')->assertJsonCount(50,'responses')->json();$this->getJson($this->url($s).'?results=1&cursor='.$page['next_cursor'])->assertJsonCount(1,'responses')->assertJsonPath('next_cursor',null);Sanctum::actingAs(User::find(2));$this->getJson($this->url($s).'?results=1')->assertForbidden();$this->putJson($this->url($s,'missing').'/answer',['answer'=>['text'=>'a']])->assertNotFound();
 }
 public function test_question_moderation_rejects_without_persisting_an_answer(): void {
  $this->mock(ContentModerationService::class)->shouldReceive('moderate')->with('Blocked')->andReturn(['blocked'=>true,'reason'=>'Reddedildi']);
  $s=$this->story('question');Sanctum::actingAs(User::find(2));$this->putJson($this->url($s).'/answer',['answer'=>['text'=>'Blocked']])->assertUnprocessable();$this->assertDatabaseCount('story_widget_responses',0);
 }
 public function test_unique_database_key_prevents_a_second_row_for_the_same_user_and_sticker(): void {
  $s=$this->story();$fields=['story_id'=>$s->id,'sticker_id'=>'widget-1','user_id'=>2,'kind'=>'poll','option_id'=>'a'];StoryWidgetResponse::create($fields);
  try{StoryWidgetResponse::create($fields);$this->fail('Duplicate stored');}catch(\Illuminate\Database\QueryException $e){$this->assertDatabaseCount('story_widget_responses',1);}
 }
 public function test_result_avatars_are_delivered_only_to_the_owner_and_deleted_users_have_no_profile(): void {
  User::find(2)->update(['profile_image'=>'avatars/answer.jpg','avatar_url'=>'https://cdn.example.com/answer.jpg']);
  $s=$this->story('question');$url=$this->url($s);Sanctum::actingAs(User::find(2));
  $this->putJson($url.'/answer',['answer'=>['text'=>'Fotoğraflı yanıt']])->assertCreated()->assertJsonMissingPath('responses');
  $this->getJson($url.'?results=1')->assertForbidden();
  Sanctum::actingAs(User::find(1));
  $this->getJson($url.'?results=1')->assertOk()->assertJsonPath('responses.0.user.profile_image','avatars/answer.jpg')->assertJsonPath('responses.0.user.avatar_url','https://cdn.example.com/answer.jpg');
  User::find(2)->delete();
  $this->getJson($url.'?results=1')->assertOk()->assertJsonPath('responses.0.user',null);
 }
 public function test_owner_poll_vote_is_counted_once_and_keeps_owner_results(): void {
  $s=$this->story();$url=$this->url($s);
  $this->getJson($url)->assertOk()->assertJsonPath('can_respond',true)->assertJsonPath('count',0);
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'missing']])->assertUnprocessable();
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'b']])->assertCreated()->assertJsonPath('mine.optionId','b')->assertJsonPath('can_respond',false)->assertJsonPath('options.b',1);
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'b']])->assertOk()->assertJsonPath('count',1);
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'a']])->assertConflict();
  $this->getJson($url.'?results=1')->assertOk()->assertJsonPath('responses.0.user.id',1)->assertJsonPath('count',1);
  $this->assertDatabaseCount('story_widget_responses',1);
  $s->update(['expires_at'=>now()->subSecond()]);
  $this->getJson($url)->assertOk()->assertJsonPath('can_respond',false);
  $this->putJson($url.'/answer',['answer'=>['optionId'=>'b']])->assertGone();
 }
 public function test_moderated_polls_do_not_accept_owner_votes(): void {
  (require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();
  $poll=$this->story();$poll->forceFill(['moderated_at'=>now()])->save();
  $this->getJson($this->url($poll))->assertJsonPath('can_respond',false);
  $this->putJson($this->url($poll).'/answer',['answer'=>['optionId'=>'a']])->assertGone();
  $this->assertDatabaseCount('story_widget_responses',0);
 }
 public function test_owner_can_answer_questions_and_sliders_once_even_when_replies_to_others_are_disabled(): void {
  (require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();
  \Illuminate\Support\Facades\DB::table('story_user_controls')->insert(['user_id'=>1,'target_id'=>1,'replies_disabled'=>true]);
  foreach(['question'=>['text'=>'Kendi yanıtım'],'slider'=>['value'=>.5]]as$kind=>$answer){
   $s=$this->story($kind);$url=$this->url($s);
   $this->getJson($url)->assertOk()->assertJsonPath('can_respond',true);
   $this->putJson($url.'/answer',['answer'=>$answer])->assertCreated()->assertJsonPath('mine',$answer)->assertJsonPath('can_respond',false)->assertJsonPath('count',1);
   $this->putJson($url.'/answer',['answer'=>$answer])->assertOk()->assertJsonPath('count',1);
   $this->putJson($url.'/answer',['answer'=>$kind==='question'?['text'=>'Başka yanıt']:['value'=>.8]])->assertConflict();
   $this->getJson($url.'?results=1')->assertOk()->assertJsonPath('responses.0.user.id',1);
   $s->update(['expires_at'=>now()->subSecond()]);
   $this->getJson($url)->assertJsonPath('can_respond',false);
   $this->putJson($url.'/answer',['answer'=>$answer])->assertGone();
  }
  $this->assertDatabaseCount('story_widget_responses',2);
 }
 public function test_owner_first_slider_reaction_on_close_friends_story_needs_no_self_membership(): void {
  (require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();
  $s=$this->story('slider');$s->update(['audience'=>'close_friends','close_friends_only'=>true]);
  User::find(1)->update(['is_private_account'=>true]);
  \Illuminate\Support\Facades\DB::table('story_user_controls')->insert(['user_id'=>1,'target_id'=>1,'replies_disabled'=>true]);
  $url=$this->url($s);
  $this->getJson($url)->assertOk()->assertJsonPath('active',true)->assertJsonPath('mine',null)->assertJsonPath('can_respond',true)->assertJsonPath('count',0);
  $this->putJson($url.'/answer',['answer'=>['value'=>.82]])->assertCreated()->assertJsonPath('mine.value',.82)->assertJsonPath('can_respond',false);
  $this->putJson($url.'/answer',['answer'=>['value'=>.82]])->assertOk()->assertJsonPath('count',1);
  $this->putJson($url.'/answer',['answer'=>['value'=>.2]])->assertConflict();
  $this->getJson($url.'?results=1')->assertOk()->assertJsonPath('responses.0.user.id',1)->assertJsonPath('responses.0.answer.value',.82);
  Sanctum::actingAs(User::find(2));
  $this->getJson($url)->assertForbidden();$this->putJson($url.'/answer',['answer'=>['value'=>1]])->assertForbidden();
  $this->assertDatabaseCount('story_widget_responses',1);
 }
 public function test_question_reply_permissions_are_enforced_on_reads_and_writes_without_disabling_polls(): void {
  (require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();
  $question=$this->story('question');$poll=$this->story();
  \Illuminate\Support\Facades\DB::table('story_user_controls')->insert(['user_id'=>1,'target_id'=>2,'replies_disabled'=>true]);
  Sanctum::actingAs(User::find(2));
  $this->getJson($this->url($question))->assertOk()->assertJsonPath('can_respond',false)->assertHeader('Cache-Control','no-store, private');
  $this->putJson($this->url($question).'/answer',['answer'=>['text'=>'Gizlilik aşılmamalı']])->assertForbidden();
  $this->putJson($this->url($poll).'/answer',['answer'=>['optionId'=>'a']])->assertCreated();
  \Illuminate\Support\Facades\DB::table('story_user_controls')->delete();
  $this->putJson($this->url($question).'/answer',['answer'=>['text'=>'İzinli yanıt']])->assertCreated();
  \Illuminate\Support\Facades\DB::table('story_user_controls')->insert(['user_id'=>1,'target_id'=>1,'replies_disabled'=>true]);
  Sanctum::actingAs(User::find(3));
  $this->getJson($this->url($question))->assertJsonPath('can_respond',false);
  $this->putJson($this->url($question).'/answer',['answer'=>['text'=>'Genel kapatma']])->assertForbidden();
  $this->assertDatabaseCount('story_widget_responses',2);
 }
 public function test_unauthenticated_clients_cannot_read_or_answer_widgets(): void {
  $s=$this->story();$this->app['auth']->forgetGuards();$this->getJson($this->url($s))->assertUnauthorized();$this->putJson($this->url($s).'/answer',['answer'=>['optionId'=>'a']])->assertUnauthorized();$this->assertDatabaseCount('story_widget_responses',0);
 }
}
