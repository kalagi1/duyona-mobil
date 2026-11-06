<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void { Schema::table('stories',fn(Blueprint $table)=>$table->json('interactions')->nullable()); }
 public function down(): void { throw new RuntimeException('Story interactions contain user data; use a reviewed backup to roll back.'); }
};
