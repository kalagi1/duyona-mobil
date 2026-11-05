<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up():void {
  Schema::create('story_analytics_events',function(Blueprint $t){
   $t->id();$t->foreignId('story_id')->constrained()->cascadeOnDelete();$t->foreignId('user_id')->constrained()->cascadeOnDelete();
   $t->uuid('visit_id');$t->string('kind',24);$t->string('target',100)->default('');$t->timestamp('created_at')->useCurrent();
   $t->unique(['story_id','user_id','visit_id','kind','target'],'story_analytics_event_unique');
   $t->index(['story_id','kind','user_id']);$t->index(['story_id','user_id','created_at']);
  });
 }
 public function down():void {Schema::dropIfExists('story_analytics_events');}
};
