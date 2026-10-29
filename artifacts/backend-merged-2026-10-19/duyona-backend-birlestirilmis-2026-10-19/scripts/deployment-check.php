<?php
// Read-only: never runs migrations or changes production data.
require dirname(__DIR__).'/vendor/autoload.php';
$app = require dirname(__DIR__).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$errors=[];
try {
    $schema=Illuminate\Support\Facades\Schema::getFacadeRoot();
    foreach (['users'=>['id','email','username','password','role','deleted_at','session_price','is_banned','is_suspended'], 'rooms'=>['id'], 'service_areas'=>['id','title'], 'psychologist_service_area'=>['user_id','service_area_id'], 'personal_access_tokens'=>['token','expires_at']] as $table=>$columns) {
        if (!$schema->hasTable($table)) {$errors[]="Missing table: $table";continue;}
        foreach ($columns as $column) if (!$schema->hasColumn($table,$column)) $errors[]="Missing column: $table.$column";
    }
    if (!$schema->hasTable('migrations')) {
        $errors[]='Missing migrations history';
    } else {
        $applied=Illuminate\Support\Facades\DB::table('migrations')->pluck('migration')->all();
        foreach (glob(database_path('migrations/*.php')) as $file) {
            $name=pathinfo($file,PATHINFO_FILENAME);
            if (!str_starts_with($name,'2026_10_10_') && !in_array($name,$applied,true)) $errors[]="Baseline migration not recorded: $name";
        }
    }
    foreach (app('router')->getRoutes() as $route) {
        $action=$route->getActionName();
        if (!str_contains($action,'@'))continue;
        [$class,$method]=explode('@',$action,2);
        if (!class_exists($class)||!method_exists($class,$method))$errors[]="Missing action: $action";
    }
} catch (Throwable $e) {
    $errors[]='Database/bootstrap check failed ('.get_class($e).'). Check server configuration privately.';
}
foreach($errors as $error)fwrite(STDERR,$error.PHP_EOL);
if ($errors) {fwrite(STDERR,"STOP: reconcile the live schema and migration history before deploying. No data changed.\n");exit(1);}
echo "PASS: checked baseline schema, migration history and route targets. Back up before applying the October migrations.\n";
