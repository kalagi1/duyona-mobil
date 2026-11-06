<?php
// Upgrade an existing installation. Never creates a new baseline or resets data.
require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use Illuminate\Support\Facades\{Artisan, DB, Schema};

$apply = ($argv[1] ?? '--check') === '--apply';
try {
    if (!in_array($argv[1] ?? '--check', ['--check', '--apply'], true)) throw new RuntimeException('Use --check or --apply.');
    if (config('app.debug') || !app()->environment('production')) throw new RuntimeException('Set APP_ENV=production and APP_DEBUG=false, then clear config cache.');
    if (!config('app.key')) throw new RuntimeException('Existing APP_KEY must be present.');
    foreach (['users', 'rooms', 'stories', 'posts', 'migrations'] as $table) {
        if (!Schema::hasTable($table)) throw new RuntimeException("Existing database table missing: $table");
    }
    if (!app(App\Services\StoryMediaValidation::class)->videoAvailable()) throw new RuntimeException('Video validation unavailable. Install Composer dependencies and ffprobe.');
    foreach (['gd', 'mbstring', 'fileinfo', 'openssl', 'pdo'] as $extension) {
        if (!extension_loaded($extension)) throw new RuntimeException("Missing PHP extension: $extension");
    }
    foreach (['storage', 'bootstrap/cache'] as $dir) {
        if (!is_writable(base_path($dir))) throw new RuntimeException("Not writable by CLI user: $dir");
    }
    foreach (app('router')->getRoutes() as $route) {
        $action = $route->getActionName();
        if (!str_contains($action, '@')) continue;
        [$class, $method] = explode('@', $action, 2);
        if (!class_exists($class) || !method_exists($class, $method)) throw new RuntimeException("Missing route action: $action");
    }
    $applied = DB::table('migrations')->pluck('migration')->all();
    $paths = [];
    foreach (glob(database_path('migrations/*.php')) as $file) {
        $name = pathinfo($file, PATHINFO_FILENAME);
        if (in_array($name, $applied, true)) continue;
        if ($name < '2026_10_10_') throw new RuntimeException("Unrecorded historical migration: $name. Reconcile existing schema before upgrade.");
        if ($name === '2026_10_10_170000_reset_service_areas_to_catalog') {
            echo "SKIP destructive optional migration: $name\n";
            continue;
        }
        $paths[] = 'database/migrations/'.basename($file);
    }
    echo count($paths)." pending upgrade migrations\n";
    foreach ($paths as $path) echo $path.PHP_EOL;
    if (!$apply) { echo "CHECK PASSED. No migrations executed.\n"; exit(0); }
    if ($paths) {
        $code = Artisan::call('migrate', ['--path' => $paths, '--force' => true]);
        echo Artisan::output();
        if ($code !== 0) throw new RuntimeException('Migration failed. Keep maintenance mode active and inspect the output.');
    }
    if (!Schema::hasColumns('stories', ['media_disk', 'media_storage_path', 'interactions', 'reshare_source', 'resharing_allowed'])) throw new RuntimeException('Story schema verification failed.');
    foreach (['jobs', 'failed_jobs', 'story_publications', 'story_uploads', 'story_user_controls', 'story_widget_responses'] as $table) {
        if (!Schema::hasTable($table)) throw new RuntimeException("Required table missing after upgrade: $table");
    }
    echo "UPGRADE PASSED\n";
} catch (Throwable $error) {
    fwrite(STDERR, "STOP: ".$error->getMessage().PHP_EOL);
    exit(1);
}
