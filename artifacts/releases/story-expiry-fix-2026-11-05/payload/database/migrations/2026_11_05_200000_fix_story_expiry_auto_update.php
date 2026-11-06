<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        if (!in_array(DB::getDriverName(), ['mysql', 'mariadb'], true)) {
            return;
        }

        // Older MySQL/MariaDB silently gives the first TIMESTAMP an ON UPDATE
        // clause. A media-path/published-at update must never change expiry.
        $tables = ['stories', 'story_uploads'];
        foreach ($tables as $table) {
            $column = DB::selectOne("SHOW FULL COLUMNS FROM `$table` WHERE Field = 'expires_at'");
            if (!$column || strtolower($column->Type) !== 'timestamp' || $column->Null !== 'NO') {
                throw new RuntimeException("Unexpected $table.expires_at definition; no automatic conversion allowed.");
            }
        }
        foreach ($tables as $table) {
            // An explicit DEFAULT prevents the legacy implicit ON UPDATE from
            // being reintroduced even with explicit_defaults_for_timestamp=OFF.
            DB::statement("ALTER TABLE `$table` MODIFY COLUMN `expires_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP");
        }
    }

    public function down(): void
    {
        throw new RuntimeException('Do not restore automatic expiry updates. Use the reviewed deployment backup for recovery.');
    }
};
