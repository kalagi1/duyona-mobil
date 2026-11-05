<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('story_user_controls',function(Blueprint $t){$t->id();$t->foreignId('user_id')->constrained('users')->cascadeOnDelete();$t->foreignId('target_id')->constrained('users')->cascadeOnDelete();$t->boolean('muted')->default(false);$t->boolean('hidden')->default(false);$t->boolean('hide_from')->default(false);$t->boolean('replies_disabled')->default(false);$t->timestamps();$t->unique(['user_id','target_id']);});
  Schema::table('stories',fn(Blueprint $t)=>$t->timestamp('moderated_at')->nullable());
  Schema::table('story_reports',function(Blueprint $t){$t->string('status',20)->default('open')->index();$t->unsignedBigInteger('resolved_by')->nullable();$t->timestamp('resolved_at')->nullable();$t->json('action_history')->nullable();});
 }
 public function down(): void {throw new RuntimeException('Safety decisions and moderation history must not be removed automatically.');}
};
