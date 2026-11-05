<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::create('story_widget_responses',function(Blueprint $t){
   $t->id();$t->foreignId('story_id')->constrained('stories')->cascadeOnDelete();$t->string('sticker_id',100);
   $t->foreignId('user_id')->constrained('users')->cascadeOnDelete();$t->string('kind',20);
   $t->string('option_id',40)->nullable();$t->text('answer_text')->nullable();$t->decimal('slider_value',5,4)->nullable();$t->timestamps();
   $t->unique(['story_id','sticker_id','user_id'],'story_widget_user_once');$t->index(['story_id','sticker_id','id'],'story_widget_results');
  });
 }
 public function down(): void { Schema::dropIfExists('story_widget_responses'); }
};
