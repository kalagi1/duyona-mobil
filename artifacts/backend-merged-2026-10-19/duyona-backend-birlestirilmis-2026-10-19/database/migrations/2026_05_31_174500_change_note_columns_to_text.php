<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('appointments', 'note')) {
            DB::statement('ALTER TABLE appointments MODIFY note TEXT NULL');
        }

        if (Schema::hasColumn('calendar_slots', 'note')) {
            DB::statement('ALTER TABLE calendar_slots MODIFY note TEXT NULL');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('appointments', 'note')) {
            DB::statement('ALTER TABLE appointments MODIFY note VARCHAR(255) NULL');
        }

        if (Schema::hasColumn('calendar_slots', 'note')) {
            DB::statement('ALTER TABLE calendar_slots MODIFY note VARCHAR(255) NULL');
        }
    }
};
