<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ice_breaker_questions', function (Blueprint $table) {
            $table->id();
            $table->text('text');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        if (DB::table('ice_breaker_questions')->count() === 0) {
            DB::table('ice_breaker_questions')->insert([
                [
                    'text' => 'En büyük korkun nedir ve bununla nasıl başa çıkıyorsun?',
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
                [
                    'text' => 'Son zamanlarda seni en çok mutlu eden şey neydi?',
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
                [
                    'text' => 'Çocukluğundan unutamadığın bir anı anlatır mısın?',
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
                [
                    'text' => 'Stresli zamanlarda kendini nasıl sakinleştirirsin?',
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
                [
                    'text' => 'Hayatında değiştirmek istediğin küçük bir alışkanlık var mı?',
                    'is_active' => true,
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('ice_breaker_questions');
    }
};
