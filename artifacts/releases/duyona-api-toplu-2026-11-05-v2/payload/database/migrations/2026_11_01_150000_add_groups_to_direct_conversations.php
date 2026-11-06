<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('direct_conversations', function(Blueprint $t) {
   if (!Schema::hasColumn('direct_conversations','is_group')) $t->boolean('is_group')->default(false);
   if (!Schema::hasColumn('direct_conversations','name')) $t->string('name',80)->nullable();
  });
 }
 public function down(): void { Schema::table('direct_conversations', fn(Blueprint $t) => $t->dropColumn(['is_group','name'])); }
};
