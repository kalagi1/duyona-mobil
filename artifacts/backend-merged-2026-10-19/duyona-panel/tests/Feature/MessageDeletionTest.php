<?php
namespace Tests\Feature;
use Tests\TestCase;
use App\Models\{DirectConversation, DirectConversationParticipant, DirectMessage, User};
use App\Http\Controllers\Api\DirectMessageController;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\{Schema, Storage, Http};
use Illuminate\Http\Request;
class MessageDeletionTest extends TestCase {
    protected function setUp(): void {
        parent::setUp();
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        Schema::create('users', function(Blueprint $t){$t->id();foreach(['name','username','avatar_url','profile_image','role'] as $c)$t->string($c)->nullable();$t->softDeletes();$t->timestamps();});
        Schema::create('direct_conversations',function(Blueprint $t){$t->id();$t->integer('created_by_user_id')->nullable();$t->boolean('is_request')->default(false);$t->boolean('is_group')->default(false);$t->string('name')->nullable();$t->string('avatar_path')->nullable();$t->text('description')->nullable();$t->timestamps();});
        Schema::create('direct_conversation_participants',function(Blueprint $t){$t->id();$t->integer('conversation_id');$t->integer('user_id');$t->boolean('is_muted')->default(false);$t->unsignedBigInteger('cleared_before_message_id')->default(0);$t->timestamp('hidden_at')->nullable();$t->timestamp('last_read_at')->nullable();$t->timestamps();});
        Schema::create('direct_messages',function(Blueprint $t){$t->id();$t->integer('conversation_id');$t->integer('user_id');$t->string('message');$t->integer('reply_to_id')->nullable();foreach(['attachment_path','attachment_type','attachment_name','attachment_size'] as $c)$t->string($c)->nullable();$t->timestamp('deleted_at')->nullable();$t->timestamps();});
        Storage::fake('public'); Http::fake();
    }
    public function test_muted_recipient_gets_no_push_and_can_enable_it_again(): void {
        Schema::create('user_device_tokens', function(Blueprint $t) { $t->id(); $t->integer('user_id'); $t->string('expo_push_token'); });
        foreach ([1,2,3,4] as $id) User::forceCreate(['id'=>$id,'name'=>'User '.$id]);
        $conversation = DirectConversation::create(['is_group'=>true,'created_by_user_id'=>1,'name'=>'Test']);
        foreach ([1,2,3] as $id) {
            DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>$id]);
            \Illuminate\Support\Facades\DB::table('user_device_tokens')->insert(['user_id'=>$id,'expo_push_token'=>'token-'.$id]);
        }
        $controller = app(DirectMessageController::class);
        $request = Request::create('/', 'PUT', ['is_muted'=>true]);
        $request->setUserResolver(fn()=>User::find(2));
        $controller->updateNotificationPreference($request,$conversation);
        $this->assertTrue(DirectConversationParticipant::where('user_id',2)->first()->is_muted);
        $this->assertFalse(DirectConversationParticipant::where('user_id',3)->first()->is_muted);
        $message = DirectMessage::create(['conversation_id'=>$conversation->id,'user_id'=>1,'message'=>'Test message']);
        $method = new \ReflectionMethod($controller,'notifyConversationParticipants');
        $method->invoke($controller,$conversation->id,$message,1);
        Http::assertNotSent(fn($r)=>str_contains($r->url(),'exp.host') && ($r->data()[0]['to'] ?? '') === 'token-2');
        Http::assertSent(fn($r)=>str_contains($r->url(),'exp.host') && ($r->data()[0]['to'] ?? '') === 'token-3');
        $request->merge(['is_muted'=>false]);
        $controller->updateNotificationPreference($request,$conversation);
        $method->invoke($controller,$conversation->id,$message,1);
        Http::assertSent(fn($r)=>str_contains($r->url(),'exp.host') && ($r->data()[0]['to'] ?? '') === 'token-2');
        $this->assertDatabaseCount('direct_messages',1);
        $request->setUserResolver(fn()=>User::find(4));
        try { $controller->updateNotificationPreference($request,$conversation); $this->fail('Nonmember changed preferences'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(403,$e->getStatusCode()); }
    }

    public function test_owner_can_delete_and_repeating_delete_is_safe(): void {
        $user=User::forceCreate(['id'=>1]);
        $conversation=DirectConversation::create([]);
        DirectConversationParticipant::create(['conversation_id'=>$conversation->id,'user_id'=>1]);
        Storage::disk('public')->put('direct-messages/test.m4a','test');
        $message=DirectMessage::create(['conversation_id'=>$conversation->id,'user_id'=>1,'message'=>'hello','attachment_path'=>'direct-messages/test.m4a']);
        $request=Request::create('/','DELETE');$request->setUserResolver(fn()=>$user);
        $controller=app(DirectMessageController::class);
        $this->assertSame(200,$controller->deleteMessage($request,$conversation,$message)->status());
        $this->assertNotNull($message->fresh()->deleted_at);
        $this->assertSame('', $message->fresh()->message);
        Storage::disk('public')->assertMissing('direct-messages/test.m4a');
        $this->assertSame(200,$controller->deleteMessage($request,$conversation,$message->fresh())->status());
        $foreign=DirectMessage::create(['conversation_id'=>$conversation->id,'user_id'=>2,'message'=>'other']);
        $this->assertSame(403,$controller->deleteMessage($request,$conversation,$foreign)->status());
        $this->assertNull($foreign->fresh()->deleted_at);
    }
    public function test_base64_audio_without_text_is_saved(): void {
        $user = User::forceCreate(['id' => 1]);
        $conversation = DirectConversation::create([]);
        DirectConversationParticipant::create(['conversation_id' => $conversation->id, 'user_id' => 1]);
        // Valid PCM WAV header and 100 ms of silence; no native recorder required.
        $pcm = str_repeat("\0", 1600);
        $wav = 'RIFF'.pack('V', 36 + strlen($pcm)).'WAVEfmt '.pack('VvvVVvv',16,1,1,8000,16000,2,16).'data'.pack('V',strlen($pcm)).$pcm;
        $request = Request::create('/', 'POST', [
            'message' => '', 'attachment_base64' => 'data:audio/wav;base64,'.base64_encode($wav)
        ]);
        $request->setUserResolver(fn() => $user);
        $response = app(DirectMessageController::class)->send($request, $conversation);
        $this->assertSame(201, $response->status());
        $this->assertSame('audio', $response->getData(true)['attachment_type']);
        $message = DirectMessage::firstOrFail();
        Storage::disk('public')->assertExists($message->attachment_path);
        $this->assertSame($wav, Storage::disk('public')->get($message->attachment_path));
    }

    public function test_group_creation_and_membership_protect_messages(): void {
        Schema::create('user_blocks', function(Blueprint $t) { $t->id(); $t->integer('blocker_id'); $t->integer('blocked_user_id'); });
        Schema::create('user_follows', function(Blueprint $t) { $t->id(); $t->integer('follower_id'); $t->integer('followed_id'); $t->string('status'); });
        Schema::create('user_device_tokens', function(Blueprint $t) { $t->id(); $t->integer('user_id'); $t->string('expo_push_token'); });
        foreach ([1,2,3,4] as $id) User::forceCreate(['id'=>$id,'name'=>'Member '.$id]);
        foreach ([2,3] as $id) \Illuminate\Support\Facades\DB::table('user_follows')->insert(['follower_id'=>1,'followed_id'=>$id,'status'=>'accepted']);
        $request = Request::create('/', 'POST', ['name'=>'  Arkadaşlar  ','user_ids'=>[2,3]]);
        $request->setUserResolver(fn()=>User::find(1));
        $controller = app(DirectMessageController::class);
        $response = $controller->createGroup($request);
        $this->assertSame(201,$response->status());
        $this->assertSame('Arkadaşlar',$response->getData(true)['name']);
        $this->assertTrue($response->getData(true)['is_group']);
        $conversation = DirectConversation::firstOrFail();
        $this->assertSame(3,$conversation->participants()->count());
        $this->assertFalse($conversation->is_request);
        $photoRequest = Request::create('/', 'PUT', ['image_base64'=>'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=']);
        $photoRequest->setUserResolver(fn()=>User::find(2));
        $photoResponse = $controller->updateGroupPhoto($photoRequest,$conversation);
        $this->assertSame(200,$photoResponse->status());
        $this->assertNotEmpty($photoResponse->getData(true)['participant']['avatar_url']);
        $photoPath = $conversation->fresh()->avatar_path;
        Storage::disk('public')->assertExists($photoPath);
        $photoRequest->setUserResolver(fn()=>User::find(4));
        try { $controller->updateGroupPhoto($photoRequest,$conversation); $this->fail('Nonmember changed group photo'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(403,$e->getStatusCode()); }
        $this->assertSame($photoPath,$conversation->fresh()->avatar_path);

        $details = $controller->groupDetails($request, $conversation)->getData(true);
        $this->assertTrue($details['can_manage_members']);
        $this->assertCount(3, $details['members']);
        $request->merge(['name'=>'Yeni isim', 'description'=>'Grup açıklaması']);
        $this->assertSame('Grup açıklaması', $controller->updateGroup($request, $conversation)->getData(true)['description']);
        \Illuminate\Support\Facades\DB::table('user_follows')->insert(['follower_id'=>1,'followed_id'=>4,'status'=>'accepted']);
        $request->merge(['user_ids'=>[4]]);
        $this->assertCount(4, $controller->addGroupMembers($request,$conversation)->getData(true)['members']);
        $this->assertCount(4, $controller->addGroupMembers($request,$conversation)->getData(true)['members']);
        $request->setUserResolver(fn()=>User::find(2));
        foreach (['add','remove'] as $operation) {
            try {
                if ($operation === 'add') $controller->addGroupMembers($request,$conversation);
                else $controller->removeGroupMember($request,$conversation,4);
                $this->fail('Non-admin changed members');
            } catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(403,$e->getStatusCode()); }
        }
        $request->setUserResolver(fn()=>User::find(1));
        try { $controller->removeGroupMember($request,$conversation,1); $this->fail('Removed administrator'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(422,$e->getStatusCode()); }
        $this->assertCount(3, $controller->removeGroupMember($request,$conversation,4)->getData(true)['members']);
        $request->setUserResolver(fn()=>User::find(4));
        try { $controller->groupDetails($request,$conversation); $this->fail('Removed user read group details'); }
        catch (\Symfony\Component\HttpKernel\Exception\HttpException $e) { $this->assertSame(403,$e->getStatusCode()); }

        $request->setUserResolver(fn()=>User::find(4));
        $this->assertSame(403,$controller->messages($request,$conversation)->status());
        $this->assertSame(403,$controller->send($request,$conversation)->status());
        $request->setUserResolver(fn()=>User::find(2));
        $this->assertSame(200,$controller->messages($request,$conversation)->status());
        $request->merge(['message'=>'Herkese merhaba']);
        $sent = $controller->send($request,$conversation);
        $this->assertSame(201,$sent->status());
        $this->assertSame(2,$sent->getData(true)['user_id']);
        $request->setUserResolver(fn()=>User::find(3));
        $history = $controller->messages($request,$conversation)->getData(true);
        $this->assertSame('Herkese merhaba',$history['items'][0]['message']);
        $this->assertTrue($history['is_group']);
        $this->assertNull($history['peer_last_read_at']);
        $this->assertNull(DirectConversationParticipant::where('conversation_id',$conversation->id)->where('user_id',3)->first()->last_read_at);
        $beforeRead = $controller->conversations($request)->getData(true);
        $this->assertSame(1, $beforeRead[0]['unread_count']);
        $controller->markRead($request,$conversation);
        $this->assertNotNull(DirectConversationParticipant::where('conversation_id',$conversation->id)->where('user_id',3)->first()->last_read_at);
        $afterRead = $controller->conversations($request)->getData(true);
        $this->assertSame(0, $afterRead[0]['unread_count']);
        \Illuminate\Support\Facades\DB::table('user_blocks')->insert(['blocker_id'=>3,'blocked_user_id'=>1]);
        $request->setUserResolver(fn()=>User::find(1));
        $request->merge(['user_ids'=>[2,3]]);
        $this->expectException(\Symfony\Component\HttpKernel\Exception\HttpException::class);
        $controller->createGroup($request);
    }

    public function test_reply_preview_preserves_author_media_and_deleted_state(): void {
        $user = User::forceCreate(['id'=>1, 'name'=>'Ayşe']);
        User::forceCreate(['id'=>2, 'name'=>'Deniz']);
        $conversation = DirectConversation::create(['is_group'=>true, 'name'=>'Arkadaşlar']);
        DirectConversationParticipant::create(['conversation_id'=>$conversation->id, 'user_id'=>1]);
        $originalText = str_repeat('Fotoğrafın açıklaması ', 10);
        $original = DirectMessage::create(['conversation_id'=>$conversation->id, 'user_id'=>2, 'message'=>$originalText, 'attachment_type'=>'image', 'attachment_path'=>'direct-messages/photo.jpg']);
        $request = Request::create('/', 'POST', ['message'=>'Harika', 'reply_to_id'=>$original->id]);
        $request->setUserResolver(fn()=>$user);
        $controller = app(DirectMessageController::class);
        $response = $controller->send($request, $conversation);
        $this->assertSame(201, $response->status());
        $preview = $response->getData(true)['reply_to'];
        $this->assertSame($original->id, $preview['id']);
        $this->assertSame('Deniz', $preview['sender_name']);
        $this->assertSame($originalText, $preview['message']);
        $this->assertSame('image', $preview['attachment_type']);
        $this->assertNotEmpty($preview['attachment_url']);
        $history = $controller->messages($request, $conversation)->getData(true);
        $reply = collect($history['items'])->firstWhere('reply_to_id', $original->id);
        $this->assertSame($preview, $reply['reply_to']);
        $original->update(['deleted_at'=>now()]);
        $history = $controller->messages($request, $conversation)->getData(true);
        $reply = collect($history['items'])->firstWhere('reply_to_id', $original->id);
        $this->assertSame('Bu mesaj silindi', $reply['reply_to']['message']);
        $this->assertTrue($reply['reply_to']['is_deleted']);
        $this->assertNull($reply['reply_to']['attachment_url']);
        $this->assertNull($reply['reply_to']['attachment_type']);
    }

}
