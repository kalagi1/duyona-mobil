<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void { if (!Schema::hasColumn('direct_conversation_participants','cleared_before_message_id')) Schema::table('direct_conversation_participants',function(Blueprint $t){$t->unsignedBigInteger('cleared_before_message_id')->default(0);}); }
 public function down(): void { Schema::table('direct_conversation_participants',fn(Blueprint $t)=>$t->dropColumn('cleared_before_message_id')); }
};
