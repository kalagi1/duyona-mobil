<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('user_notification_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained('users')->cascadeOnDelete();
            $table->boolean('push_enabled')->default(true);
            $table->boolean('messages_enabled')->default(true);
            $table->boolean('social_enabled')->default(true);
            $table->boolean('rooms_enabled')->default(true);
            $table->boolean('room_reminders_enabled')->default(true);
            $table->boolean('psychology_content_enabled')->default(false);
            $table->boolean('marketing_enabled')->default(false);
            $table->boolean('web_info_enabled')->default(false);
            $table->string('marketing_frequency', 20)->default('balanced');
            $table->string('timezone', 64)->default('Europe/Istanbul');
            $table->timestamps();
        });

        Schema::create('notification_dispatches', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('category', 40)->index();
            $table->string('dedupe_key', 191)->nullable();
            $table->string('status', 20)->default('sent');
            $table->string('source_type', 60)->nullable();
            $table->unsignedBigInteger('source_id')->nullable();
            $table->timestamp('opened_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'dedupe_key']);
            $table->index(['user_id', 'category', 'created_at']);
        });

        Schema::create('notification_campaigns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('admin_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 100);
            $table->string('body', 500);
            $table->string('category', 40)->default('marketing');
            $table->string('audience', 30)->default('all');
            $table->string('target_type', 20)->default('screen');
            $table->string('target_value', 500)->nullable();
            $table->timestamp('scheduled_at')->nullable();
            $table->string('status', 20)->default('draft');
            $table->unsignedInteger('sent_count')->default(0);
            $table->unsignedInteger('failed_count')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->index(['status', 'scheduled_at']);
        });

        Schema::create('notification_content_pool', function (Blueprint $table) {
            $table->id();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('title',100)->default('Bugünün psikoloji notu');
            $table->string('body',500);
            $table->string('screen_path',120)->default('/discover/updates');
            $table->json('interest_tags')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('last_sent_at')->nullable();
            $table->timestamps();
        });

        foreach ([
            'Bir odaya girip neden geldiğini unuttun mu? Bunun bir açıklaması olabilir.',
            'Bazen neden hayır diyemiyoruz? Sınır koymanın psikolojisini keşfet.',
            'Sürekli aynı konuşmayı düşünüyor musun?', 'Dinlenirken bile suçluluk hissediyor musun?',
            'Neden bazı şeyleri sürekli erteliyoruz?', 'Herkesi memnun etmek neden bu kadar yorucu?',
            'Zihnimiz neden özellikle geceleri daha fazla düşünüyor?', 'Kendinle nasıl konuştuğunu hiç fark ettin mi?',
            'Bazen hiçbir şey yapmak istememenin nedenleri neler olabilir?', 'Her şeyi kontrol etmeye çalışmak neden yorucu?',
        ] as $body) {
            \Illuminate\Support\Facades\DB::table('notification_content_pool')->insert([
                'title'=>'Bugünün psikoloji notu','body'=>$body,'screen_path'=>'/discover/updates',
                'is_active'=>true,'created_at'=>now(),'updated_at'=>now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_content_pool');
        Schema::dropIfExists('notification_campaigns');
        Schema::dropIfExists('notification_dispatches');
        Schema::dropIfExists('user_notification_preferences');
    }
};
