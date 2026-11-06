<?php
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$root=realpath($argv[1]??'');$backup=realpath($argv[2]??'');
if(!$root||!$backup||str_starts_with($backup.'/', $root.'/'))throw new RuntimeException('Backup must be outside API.');
require $root.'/vendor/autoload.php';$app=require $root.'/bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$driver=Illuminate\Support\Facades\DB::getDriverName();if(!in_array($driver,['mysql','mariadb'],true))throw new RuntimeException('Expected MySQL/MariaDB deployment.');
$result=[];foreach(['stories','story_uploads']as$table)$result[$table]=(array)Illuminate\Support\Facades\DB::selectOne("SHOW CREATE TABLE `$table`");
if(file_put_contents($backup.'/schema-before.json',json_encode($result,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR))===false)throw new RuntimeException('Backup write failed.');
echo "SCHEMA BACKUP OK\n";
