<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void { Schema::table('direct_conversations', function(Blueprint $t) {
  if (!Schema::hasColumn('direct_conversations','avatar_path')) $t->string('avatar_path')->nullable();
 }); }
 public function down(): void { Schema::table('direct_conversations',fn(Blueprint $t)=>$t->dropColumn('avatar_path')); }
};
