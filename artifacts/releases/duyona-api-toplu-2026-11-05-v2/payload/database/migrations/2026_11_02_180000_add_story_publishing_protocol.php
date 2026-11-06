<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::create('story_uploads', function (Blueprint $t) {
            $t->id(); $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('client_upload_id',160); $t->string('storage_path'); $t->string('cover_path')->nullable();
            $t->string('media_type',10); $t->string('mime',40); $t->unsignedBigInteger('size'); $t->char('sha256',64); $t->char('cover_sha256',64)->nullable();
            $t->json('metadata'); $t->timestamp('expires_at')->index(); $t->timestamp('published_at')->nullable(); $t->timestamps();
            $t->unique(['user_id','client_upload_id'],'story_upload_owner_key');
        });
        Schema::table('stories', function (Blueprint $t) {
            $t->string('media_disk',20)->default('public'); $t->string('media_storage_path')->nullable(); $t->string('cover_storage_path')->nullable();
            $t->string('sequence_id',100)->nullable(); $t->unsignedTinyInteger('sequence_index')->nullable();
        });
        Schema::create('story_publications', function (Blueprint $t) {
            $t->id(); $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('upload_id')->constrained('story_uploads')->restrictOnDelete();
            // The receipt survives Story deletion so a retry cannot recreate a deleted Story.
            $t->foreignId('story_id')->nullable()->constrained('stories')->nullOnDelete();
            $t->string('client_publish_id',160); $t->char('payload_hash',64); $t->string('sequence_id',100);
            $t->unsignedTinyInteger('sequence_index'); $t->unsignedTinyInteger('sequence_total'); $t->string('audience',32); $t->timestamps();
            $t->unique(['user_id','client_publish_id'],'story_publish_owner_key');
            $t->unique(['user_id','sequence_id','sequence_index'],'story_publish_sequence_order');
            $t->unique('upload_id');
        });
    }
    public function down(): void {
        Schema::dropIfExists('story_publications'); Schema::dropIfExists('story_uploads');
        Schema::table('stories',fn(Blueprint $t)=>$t->dropColumn(['media_disk','media_storage_path','cover_storage_path','sequence_id','sequence_index']));
    }
};
