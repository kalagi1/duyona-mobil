<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('notification_dispatches',function(Blueprint $t){
   $t->json('payload')->nullable();$t->unsignedBigInteger('notification_id')->nullable()->index();
   $t->unsignedInteger('attempts')->default(0);$t->timestamp('available_at')->nullable()->index();
   $t->timestamp('leased_until')->nullable();$t->timestamp('push_claimed_at')->nullable();$t->timestamp('delivered_at')->nullable();
  });
  Schema::table('direct_messages',function(Blueprint $t){
   // Keep the reference after Story deletion so a retry still matches the original intent.
   $t->unsignedBigInteger('story_id')->nullable()->index();$t->string('client_message_id',100)->nullable();$t->string('request_hash',64)->nullable();
   $t->unique(['conversation_id','user_id','client_message_id'],'dm_story_reply_idempotency');
  });
 }
 public function down(): void {
  Schema::table('direct_messages',function(Blueprint $t){$t->dropUnique('dm_story_reply_idempotency');$t->dropColumn(['story_id','client_message_id','request_hash']);});
  Schema::table('notification_dispatches',function(Blueprint $t){$t->dropColumn(['payload','notification_id','attempts','available_at','leased_until','push_claimed_at','delivered_at']);});
 }
};
