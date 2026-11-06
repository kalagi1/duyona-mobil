<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{User,Story,StoryUpload,CloseFriend,UserFollow,UserBlock};
use App\Services\ContentModerationService;
use Illuminate\Support\Facades\{Schema,Storage};
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
class StoryPublishingTest extends TestCase {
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
 public function test_actual_image_upload_is_private_and_publish_creates_story_only_after_upload(): void {
  $u=$this->image();$this->assertDatabaseCount('stories',0);$this->assertEmpty(Storage::disk('public')->allFiles());
  $r=$this->postJson('/api/stories/publish',$this->body($u['id']))->assertCreated();$id=$r->json('story_id');$this->assertStringContainsString('/api/stories/'.$id.'/media',$r->json('story.media_path'));$this->get('/api/stories/'.$id.'/media')->assertOk()->assertHeader('X-Content-Type-Options','nosniff');$this->getJson('/api/stories/publications/publish-1')->assertOk()->assertJsonPath('story_id',$id);
 }
 public function test_retries_are_idempotent_and_changed_payload_conflicts(): void {
  $f=UploadedFile::fake()->image('s.png',108,192);$bytes=file_get_contents($f->getRealPath());
  $a=$this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'same','media'=>$f],['Accept'=>'application/json'])->assertCreated()->json();
  $b=$this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'same','media'=>UploadedFile::fake()->createWithContent('s.png',$bytes)],['Accept'=>'application/json'])->assertCreated()->json();$this->assertSame($a['id'],$b['id']);$this->assertDatabaseCount('story_uploads',1);
  $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'same','media'=>UploadedFile::fake()->image('other.jpg')],['Accept'=>'application/json'])->assertConflict();
  $body=$this->body($a['id']);$id=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');$this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id);$this->postJson('/api/stories/publish',[...$body,'audience'=>'close_friends'])->assertConflict();$this->assertDatabaseCount('stories',1);
 }
 public function test_publication_receipt_and_retry_keep_original_24_hour_expiry(): void {
  $this->travelTo(\Illuminate\Support\Carbon::parse('2026-11-05 13:10:50', 'UTC'));
  try {
   $u=$this->image();$body=$this->body($u['id']);
   $first=$this->postJson('/api/stories/publish',$body)->assertCreated();$id=$first->json('story_id');
   $this->assertSame('2026-11-06T13:10:50.000000Z',$first->json('story.expires_at'));
   Story::findOrFail($id)->update(['caption'=>'Edited']);
   $this->travel(2)->hours();
   $this->getJson('/api/stories/publications/publish-1')->assertOk()->assertJsonPath('story_id',$id)->assertJsonPath('story.expires_at','2026-11-06T13:10:50.000000Z');
   $this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id)->assertJsonPath('story.expires_at','2026-11-06T13:10:50.000000Z');
   $this->assertDatabaseCount('stories',1);
   $this->travel(22)->hours();$this->travel(1)->seconds();
   $this->getJson('/api/stories/'.$id.'/media')->assertForbidden();
  } finally { $this->travelBack(); }
 }
 public function test_private_account_and_bidirectional_blocks_protect_file_requests(): void {
  User::find(1)->update(['is_private_account'=>true]);$u=$this->image();$id=$this->postJson('/api/stories/publish',$this->body($u['id']))->assertCreated()->json('story_id');
  Sanctum::actingAs(User::find(2));$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();UserFollow::create(['follower_id'=>2,'followed_id'=>1,'status'=>'pending']);$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();UserFollow::where('follower_id',2)->update(['status'=>'accepted']);$this->get('/api/stories/'.$id.'/media')->assertOk();
  foreach([[1,2],[2,1]]as$pair){UserBlock::create(['blocker_id'=>$pair[0],'blocked_user_id'=>$pair[1]]);$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();$this->getJson('/api/stories')->assertOk()->assertExactJson([]);UserBlock::query()->delete();}
 }
 public function test_close_friends_membership_is_checked_again_on_every_read(): void {
  $u=$this->image();$id=$this->postJson('/api/stories/publish',$this->body($u['id'],'cf',0,1,'close_friends'))->assertCreated()->json('story_id');Sanctum::actingAs(User::find(2));$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();CloseFriend::create(['user_id'=>1,'friend_id'=>2]);$this->get('/api/stories/'.$id.'/media')->assertOk();CloseFriend::query()->delete();$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();
 }
 public function test_foreign_upload_and_wrong_account_cannot_publish(): void {
  $u=$this->image();Sanctum::actingAs(User::find(2));$body=$this->body($u['id']);$this->postJson('/api/stories/publish',$body)->assertForbidden();$body['owner_id']=2;$this->postJson('/api/stories/publish',$body)->assertNotFound();$this->getJson('/api/stories/uploads/upload-1')->assertNotFound();$this->assertDatabaseCount('stories',0);
 }
 public function test_backend_rejects_out_of_order_or_changed_batch_audience(): void {
  $a=$this->image('a');$b=$this->image('b');$second=$this->body($b['id'],'pb',1,2);$this->postJson('/api/stories/publish',$second)->assertConflict();$this->postJson('/api/stories/publish',$this->body($a['id'],'pa',0,2))->assertCreated();$this->postJson('/api/stories/publish',[...$second,'audience'=>'close_friends'])->assertConflict();$this->postJson('/api/stories/publish',$second)->assertCreated();$this->assertSame([0,1],Story::orderBy('id')->pluck('sequence_index')->all());
 }
 public function test_deleted_and_expired_story_cannot_be_read_or_republished(): void {
  $u=$this->image();$body=$this->body($u['id']);$id=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');Story::find($id)->update(['expires_at'=>now()->subSecond()]);$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();Story::find($id)->delete();$this->postJson('/api/stories/publish',$body)->assertGone();$this->getJson('/api/stories/publications/publish-1')->assertGone();$this->assertDatabaseCount('stories',0);
 }
 public function test_broken_files_and_incomplete_upload_cannot_publish(): void {
  $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'bad','media'=>UploadedFile::fake()->createWithContent('fake.jpg','not an image')],['Accept'=>'application/json'])->assertUnprocessable();$this->assertDatabaseCount('story_uploads',0);$u=$this->image();Storage::disk('local')->put(StoryUpload::find($u['id'])->storage_path,'broken');$this->postJson('/api/stories/publish',$this->body($u['id']))->assertUnprocessable();$this->assertDatabaseCount('stories',0);
 }
 public function test_real_mp4_is_decoded_and_cover_stored_privately(): void {
  $proof=dirname(base_path(),2).'/story-video-export-phase-04b/native-proof/';$this->assertFileExists($proof.'trim-audio-overlay.mp4');
  $u=$this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'video','media'=>new UploadedFile($proof.'trim-audio-overlay.mp4','video.mp4','video/mp4',null,true),'cover'=>new UploadedFile($proof.'trim-audio-overlay.jpg','cover.jpg','image/jpeg',null,true)],['Accept'=>'application/json'])->assertCreated()->json();$this->assertSame('video',$u['media_type']);$this->assertGreaterThan(0,$u['metadata']['duration_ms']);$id=$this->postJson('/api/stories/publish',$this->body($u['id']))->assertCreated()->json('story_id');$this->get('/api/stories/'.$id.'/cover')->assertOk();
 }
 public function test_legacy_media_move_preserves_bytes_and_rows_and_is_repeatable(): void {
  $s=Story::create(['user_id'=>1,'media_path'=>'storage/stories/legacy.jpg','media_type'=>'image','expires_at'=>now()->addDay()]);Storage::disk('public')->put('stories/legacy.jpg','original bytes');$this->artisan('stories:secure-legacy-media')->assertSuccessful();$s->refresh();$this->assertSame('local',$s->media_disk);$this->assertSame('original bytes',Storage::disk('local')->get($s->media_storage_path));Storage::disk('public')->assertMissing('stories/legacy.jpg');$this->assertDatabaseCount('stories',1);$this->artisan('stories:secure-legacy-media')->assertSuccessful();
 }
 public function test_php_video_validation_works_without_server_binary_and_preserves_uploaded_bytes(): void {
  config(['story_publishing.ffprobe'=>'/does-not-exist/ffprobe']);
  $this->getJson('/api/stories/publishing-capabilities')->assertOk()->assertJsonPath('video_supported',true);
  $proof=dirname(base_path(),2).'/story-video-export-phase-04b/native-proof/';
  $u=$this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'php-video','media'=>new UploadedFile($proof.'trim-audio-overlay.mp4','video.mp4','video/mp4',null,true),'cover'=>new UploadedFile($proof.'trim-audio-overlay.jpg','cover.jpg','image/jpeg',null,true)],['Accept'=>'application/json'])->assertCreated()->json();
  $this->assertSame('mp4_metadata',$u['metadata']['validation']);$this->assertTrue($u['metadata']['has_audio']);$this->assertSame(1080,$u['metadata']['width']);$this->assertSame(1920,$u['metadata']['height']);
  $this->assertSame(hash_file('sha256',$proof.'trim-audio-overlay.mp4'),hash('sha256',Storage::disk('local')->get(StoryUpload::find($u['id'])->storage_path)));
  $id=$this->postJson('/api/stories/publish',$this->body($u['id']))->assertCreated()->json('story_id');$this->get('/api/stories/'.$id.'/media')->assertOk();
 }
 public function test_php_video_validation_rejects_truncation_wrong_codec_and_missing_cover(): void {
  config(['story_publishing.ffprobe'=>'/does-not-exist/ffprobe']);
  $proof=dirname(base_path(),2).'/story-video-export-phase-04b/native-proof/';$bytes=file_get_contents($proof.'trim-audio-overlay.mp4');
  foreach ([substr($bytes,0,-30),str_replace('avc1','hvc1',$bytes),pack('N',1000000).'ftyp'.'bad'] as $index=>$content) {
   $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'invalid-'.$index,'media'=>UploadedFile::fake()->createWithContent('bad.mp4',$content),'cover'=>new UploadedFile($proof.'trim-audio-overlay.jpg','cover.jpg','image/jpeg',null,true)],['Accept'=>'application/json'])->assertUnprocessable();
  }
  $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'no-cover','media'=>new UploadedFile($proof.'trim-audio-overlay.mp4','video.mp4','video/mp4',null,true)],['Accept'=>'application/json'])->assertUnprocessable();
  $this->post('/api/stories/uploads',['owner_id'=>1,'client_upload_id'=>'bad-cover','media'=>new UploadedFile($proof.'trim-audio-overlay.mp4','video.mp4','video/mp4',null,true),'cover'=>UploadedFile::fake()->image('cover.jpg',10,10)],['Accept'=>'application/json'])->assertUnprocessable();
  $this->assertDatabaseCount('story_uploads',0);$this->assertDatabaseCount('stories',0);$this->assertEmpty(Storage::disk('local')->allFiles());
 }
 public function test_viewer_seen_is_idempotent_and_viewer_list_is_owner_only(): void {
  $upload=$this->image();$id=$this->postJson('/api/stories/publish',$this->body($upload['id']))->assertCreated()->json('story_id');
  Sanctum::actingAs(User::find(2));
  $this->postJson('/api/stories/'.$id.'/seen')->assertOk()->assertJsonPath('status','ok');
  $this->postJson('/api/stories/'.$id.'/seen')->assertOk();
  $this->assertDatabaseCount('story_views',1);
  $this->getJson('/api/stories')->assertOk()->assertJsonPath('0.items.0.seen',true);
  $this->getJson('/api/stories/'.$id.'/viewers')->assertForbidden();
  Sanctum::actingAs(User::find(1));
  $this->getJson('/api/stories/'.$id.'/viewers')->assertOk()->assertJsonPath('count',1)->assertJsonPath('data.0.user.id',2);
 }
 public function test_viewer_like_receipt_and_close_friends_revocation_are_authoritative(): void {
  $upload=$this->image();$id=$this->postJson('/api/stories/publish',$this->body($upload['id'],'cf-viewer',0,1,'close_friends'))->assertCreated()->json('story_id');
  $this->postJson('/api/stories/'.$id.'/like')->assertOk()->assertJsonPath('liked',true);
  $this->getJson('/api/stories')->assertOk()->assertJsonPath('0.items.0.liked_by_me',true);
  $this->postJson('/api/stories/'.$id.'/like')->assertOk()->assertJsonPath('liked',false);
  Sanctum::actingAs(User::find(2));
  $this->postJson('/api/stories/'.$id.'/like')->assertForbidden();$this->postJson('/api/stories/'.$id.'/seen')->assertForbidden();
  $friend=CloseFriend::create(['user_id'=>1,'friend_id'=>2]);
  $this->get('/api/stories/'.$id.'/media')->assertOk();$this->postJson('/api/stories/'.$id.'/seen')->assertOk();
  $friend->delete();$this->getJson('/api/stories')->assertOk()->assertExactJson([]);
  $this->getJson('/api/stories/'.$id.'/media')->assertForbidden();$this->postJson('/api/stories/'.$id.'/seen')->assertForbidden();$this->postJson('/api/stories/'.$id.'/like')->assertForbidden();
 }
 private function interactions(): array {
  return ['version'=>1,'items'=>[['id'=>'mention-1','kind'=>'sticker','width'=>0.4,'height'=>0.07,'transform'=>['x'=>0.5,'y'=>0.5,'scale'=>1,'rotation'=>0],'content'=>['kind'=>'mention','userId'=>'2','label'=>'user2']]]];
 }
 public function test_interactive_stickers_round_trip_and_participate_in_idempotency(): void {
  $u=$this->image();$body=[...$this->body($u['id']),'interactions'=>$this->interactions()];
  $id=$this->postJson('/api/stories/publish',$body)->assertCreated()->assertJsonPath('story.interactions.items.0.content.userId','2')->json('story_id');
  $this->getJson('/api/stories')->assertOk()->assertJsonPath('0.items.0.interactions.version',1);
  $this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id);
  $body['interactions']['items'][0]['transform']['x']=0.6;
  $this->postJson('/api/stories/publish',$body)->assertConflict();
 }
 public function test_invalid_sticker_targets_never_create_a_story(): void {
  $u=$this->image();$base=$this->body($u['id']);
  foreach([['kind'=>'mention','userId'=>'99999','label'=>'missing'],['kind'=>'link','url'=>'javascript:alert(1)','label'=>'bad'],['kind'=>'link','url'=>'https://name:pass@example.com','label'=>'bad'],['kind'=>'location','placeId'=>'1','latitude'=>91,'longitude'=>0,'label'=>'bad']]as$content){
   $payload=$this->interactions();$payload['items'][0]['content']=$content;
   $this->postJson('/api/stories/publish',[...$base,'interactions'=>$payload])->assertUnprocessable();
  }
  $this->assertDatabaseCount('stories',0);
 }
 public function test_audience_update_is_owner_only_preserves_expiry_and_original_receipt(): void {
  $u=$this->image();$body=$this->body($u['id']);$first=$this->postJson('/api/stories/publish',$body)->assertCreated();$id=$first->json('story_id');$expiry=$first->json('story.expires_at');
  Sanctum::actingAs(User::find(2));$this->patchJson('/api/stories/'.$id.'/audience',['audience'=>'close_friends'])->assertForbidden();
  Sanctum::actingAs(User::find(1));$this->patchJson('/api/stories/'.$id.'/audience',['audience'=>'close_friends'])->assertOk()->assertJsonPath('audience','close_friends')->assertJsonPath('expires_at',$expiry);
  $this->getJson('/api/stories/publications/publish-1')->assertOk()->assertJsonPath('publication_audience','public')->assertJsonPath('story.audience','close_friends');
  Sanctum::actingAs(User::find(2));$this->getJson('/api/stories')->assertExactJson([]);$this->getJson('/api/stories/'.$id.'/media')->assertForbidden();
 }
 public function test_delete_is_owner_only_and_removes_feed_media_and_republication(): void {
  $u=$this->image();$body=$this->body($u['id']);$id=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');
  Sanctum::actingAs(User::find(2));$this->deleteJson('/api/stories/'.$id)->assertForbidden();$this->assertDatabaseCount('stories',1);
  Sanctum::actingAs(User::find(1));$this->deleteJson('/api/stories/'.$id)->assertOk()->assertJsonPath('status','deleted');
  $this->assertDatabaseCount('stories',0);$this->getJson('/api/stories')->assertExactJson([]);$this->getJson('/api/stories/'.$id.'/media')->assertNotFound();
  $this->getJson('/api/stories/publications/publish-1')->assertGone();$this->postJson('/api/stories/publish',$body)->assertGone();
 }
 public function test_reports_require_live_visibility_and_cannot_target_own_story(): void {
  $u=$this->image();$id=$this->postJson('/api/stories/publish',$this->body($u['id'],'cf-report',0,1,'close_friends'))->assertCreated()->json('story_id');
  $this->postJson('/api/stories/'.$id.'/report',['reason'=>'spam'])->assertForbidden();
  Sanctum::actingAs(User::find(2));$this->postJson('/api/stories/'.$id.'/report',['reason'=>'spam'])->assertForbidden();
  CloseFriend::create(['user_id'=>1,'friend_id'=>2]);$this->postJson('/api/stories/'.$id.'/report',['reason'=>'spam'])->assertOk();$this->assertDatabaseCount('story_reports',1);
 }

 private function textMentions(): array {
  return ['version'=>1,'items'=>[['id'=>'text-mentions','kind'=>'text','width'=>.84,'transform'=>['x'=>.5,'y'=>.5,'scale'=>1,'rotation'=>0],
   'text'=>"🙂 @user2\n@user3",'fontId'=>'modern','fontSize'=>.055,'alignment'=>'center','color'=>'#FFFFFF','background'=>null,
   'mentions'=>[['start'=>3,'end'=>9,'userId'=>'2','username'=>'user2'],['start'=>10,'end'=>16,'userId'=>'3','username'=>'user3']]]]];
 }
 public function test_multiline_text_mentions_round_trip_with_utf16_offsets_and_real_ids(): void {
  $this->getJson('/api/stories/publishing-capabilities')->assertOk()->assertJsonPath('text_mentions_version',1);
  $u=$this->image('text-mentions');$body=[...$this->body($u['id']),'interactions'=>$this->textMentions()];
  $id=$this->postJson('/api/stories/publish',$body)->assertCreated()->assertJsonPath('story.interactions.items.0.mentions.1.userId','3')->json('story_id');
  $this->getJson('/api/stories')->assertOk()->assertJsonPath('0.items.0.interactions.items.0.text',"🙂 @user2\n@user3");
  $this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$id);
  $body['interactions']['items'][0]['mentions'][1]['userId']='2';$this->postJson('/api/stories/publish',$body)->assertConflict();
 }
 public function test_text_mentions_reject_unknown_people_overlaps_invalid_styles_and_offsets(): void {
  $u=$this->image('invalid-mentions');$base=$this->body($u['id']);
  foreach(['unknown','overlap','offset','font','token','overflow']as$case){
   $payload=$this->textMentions();$layer=&$payload['items'][0];
   if($case==='unknown')$layer['mentions'][0]['userId']='999999';
   if($case==='overlap')$layer['mentions'][1]['start']=3;
   if($case==='offset')$layer['mentions'][0]['start']=2;
   if($case==='font')$layer['fontId']='untrusted-font';
   if($case==='token')$layer['mentions'][0]['username']='notuser2';
   if($case==='overflow')$layer['mentions']=array_fill(0,9,$layer['mentions'][0]);
   $this->postJson('/api/stories/publish',[...$base,'interactions'=>$payload])->assertUnprocessable();unset($layer);
  }
  $this->assertDatabaseCount('stories',0);
 }

 public function test_chain_join_is_idempotent_and_participants_respect_story_access(): void {
  (require database_path('migrations/2026_11_06_000027_add_story_chains.php'))->up();
  User::find(1)->update(['profile_image'=>'avatars/root.jpg']);
  User::find(2)->update(['profile_image'=>'avatars/private-participant.jpg','avatar_url'=>'https://cdn.example.com/participant.jpg']);
  $interactions = $this->interactions();
  $interactions['items'][0]['content'] = ['kind'=>'chain', 'label'=>'Bugünün fotoğrafı'];
  $root = $this->postJson('/api/stories/publish', [
   ...$this->body($this->image()['id']), 'interactions'=>$interactions,
  ])->assertCreated()->json('story_id');
  $this->getJson("/api/stories/$root/chain")->assertOk()->assertJsonPath('can_join', true)->assertJsonPath('join_status','available')->assertJsonPath('join_label','Bugünün fotoğrafı');

  Sanctum::actingAs(User::find(2));
  $this->getJson("/api/stories/$root/chain")->assertOk()->assertJsonPath('can_join', true);
  $upload = $this->post('/api/stories/uploads', [
   'owner_id'=>2, 'client_upload_id'=>'chain-upload', 'media'=>UploadedFile::fake()->image('join.jpg',108,192),
  ], ['Accept'=>'application/json'])->assertCreated()->json('id');
  $interactions['items'][0]['content'] = ['kind'=>'chain', 'label'=>'Sen de Ekle', 'sourceStoryId'=>$root];
  $body = [...$this->body($upload, audience:'close_friends'), 'owner_id'=>2, 'interactions'=>$interactions];
  $joined = $this->postJson('/api/stories/publish', $body)->assertCreated()->json('story_id');
  $this->postJson('/api/stories/publish', $body)->assertOk()->assertJsonPath('story_id', $joined);
  $this->getJson("/api/stories/$joined/chain")->assertOk()->assertJsonPath('can_join', false)->assertJsonCount(2, 'participants')->assertJsonPath('participants.0.profile_image','avatars/root.jpg')->assertJsonPath('participants.1.profile_image','avatars/private-participant.jpg')->assertJsonPath('participants.1.avatar_url','https://cdn.example.com/participant.jpg');

  Sanctum::actingAs(User::find(3));
  $this->getJson("/api/stories/$root/chain")->assertOk()->assertJsonCount(1, 'participants')->assertJsonMissing(['profile_image'=>'avatars/private-participant.jpg']);
  $this->getJson("/api/stories/$joined/chain")->assertNotFound();
  CloseFriend::create(['user_id'=>2, 'friend_id'=>3]);
  $this->getJson("/api/stories/$joined/chain")->assertOk()->assertJsonCount(2, 'participants');
  $thirdUpload=$this->post('/api/stories/uploads',['owner_id'=>3,'client_upload_id'=>'chain-third','media'=>UploadedFile::fake()->image('third.jpg',108,192)],['Accept'=>'application/json'])->assertCreated()->json('id');
  $third=[...$this->body($thirdUpload),'owner_id'=>3,'interactions'=>$interactions];
  $third['interactions']['items'][0]['content']=['kind'=>'chain','label'=>'Sahte konu','sourceStoryId'=>$joined];
  $this->postJson('/api/stories/publish',$third)->assertUnprocessable();
  $third['interactions']['items'][0]['content']['label']='Bugünün fotoğrafı';
  $thirdId=$this->postJson('/api/stories/publish',$third)->assertCreated()->json('story_id');
  $this->assertSame($root,Story::find($thirdId)->chain_root_id);
  $this->getJson("/api/stories/$thirdId/chain")->assertOk()->assertJsonPath('join_status','joined')->assertJsonPath('prompt','Bugünün fotoğrafı');
  Story::whereKey($root)->update(['expires_at'=>now()->subMinute()]);
  $this->getJson("/api/stories/$joined/chain")->assertNotFound();
 }

 public function test_chain_owner_can_join_their_own_topic_once_and_retry_without_duplicate_stories(): void {
  (require database_path('migrations/2026_11_06_000027_add_story_chains.php'))->up();
  $items=$this->interactions();$items['items'][0]['content']=['kind'=>'chain','label'=>'Bana ilham veren bir an'];
  $root=$this->postJson('/api/stories/publish',[...$this->body($this->image()['id']),'interactions'=>$items])->assertCreated()->json('story_id');
  $this->getJson("/api/stories/$root/chain")->assertOk()->assertJsonPath('can_join',true)->assertJsonPath('join_status','available');
  $items['items'][0]['content']['sourceStoryId']=$root;
  $body=[...$this->body($this->image('owner-chain-upload')['id'],key:'owner-chain-join',sequence:'owner-chain-sequence'),'interactions'=>$items];
  $joined=$this->postJson('/api/stories/publish',$body)->assertCreated()->json('story_id');
  $this->assertSame($root,Story::findOrFail($joined)->chain_root_id);
  $this->postJson('/api/stories/publish',$body)->assertOk()->assertJsonPath('story_id',$joined);
  $this->getJson("/api/stories/$root/chain")->assertOk()->assertJsonPath('can_join',false)->assertJsonPath('join_status','joined')->assertJsonCount(2,'participants');
  $second=[...$this->body($this->image('owner-chain-second-upload')['id'],key:'owner-chain-second',sequence:'owner-chain-second-sequence'),'interactions'=>$items];
  $this->postJson('/api/stories/publish',$second)->assertConflict();
  $this->assertDatabaseCount('stories',2);
 }
 public function test_story_reshare_rechecks_permission_and_viewer_access(): void {
  (require database_path('migrations/2026_11_06_000031_add_story_resharing.php'))->up();
  $original = Story::create(['user_id' => 2, 'media_type' => 'image', 'media_path' => 'source', 'expires_at' => now()->addDay(), 'close_friends_only' => true]);
  CloseFriend::create(['user_id' => 2, 'friend_id' => 1]);
  $upload = $this->image();
  $body = [...$this->body($upload['id']), 'reshare_source' => ['kind' => 'story', 'id' => $original->id]];
  $this->postJson('/api/stories/publish', $body)->assertForbidden();
  $permission = '/api/stories/'.$original->id.'/reshare-permission';
  $this->patchJson($permission, ['resharing_allowed' => true])->assertForbidden();
  Sanctum::actingAs(User::find(2));
  $this->patchJson($permission, ['resharing_allowed' => true])->assertOk();
  Sanctum::actingAs(User::find(1));
  $result = $this->postJson('/api/stories/publish', $body)->assertCreated();
  $result->assertJsonMissingPath('story.reshare_source');
  $id = $result->json('story_id');
  $url = '/api/stories/'.$id.'/reshare-source';
  $this->getJson($url)->assertExactJson(['kind' => 'story', 'id' => $original->id, 'userId' => 2]);
  Sanctum::actingAs(User::find(3));
  $this->getJson($url)->assertNotFound();
  Sanctum::actingAs(User::find(2));
  $this->patchJson($permission, ['resharing_allowed' => false])->assertOk();
  Sanctum::actingAs(User::find(1));
  $this->getJson($url)->assertNotFound();
  $this->postJson('/api/stories/publish', $body)->assertOk()->assertJsonPath('story_id', $id);
 }

 public function test_tagged_story_can_be_shared_without_general_permission(): void {
  (require database_path('migrations/2026_11_06_000031_add_story_resharing.php'))->up();
  $original = Story::create(['user_id' => 2, 'media_type' => 'image', 'media_path' => 'source', 'expires_at' => now()->addDay(),
   'interactions' => ['version' => 1, 'items' => [['kind' => 'sticker', 'content' => ['kind' => 'mention', 'userId' => '1']]]]]);
  $this->getJson('/api/stories')->assertJsonPath('0.items.0.can_reshare', true);
  $this->postJson('/api/stories/publish', [...$this->body($this->image()['id']), 'reshare_source' => ['kind' => 'story', 'id' => $original->id]])->assertCreated();
 }
}
