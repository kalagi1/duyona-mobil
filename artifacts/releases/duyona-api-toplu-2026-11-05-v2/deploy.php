<?php
declare(strict_types=1);
// CLI-only release helper. No HTTP endpoint, no credentials in output.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
ini_set('display_errors', '0');
error_reporting(E_ALL);
umask(0077);
function stop(string $message): never { fwrite(STDERR, "STOP: $message\n"); exit(1); }
function run(array $command, ?array $descriptors = null): void {
    $p = proc_open($command, $descriptors ?? [0=>STDIN,1=>STDOUT,2=>STDERR], $pipes);
    if (!is_resource($p) || proc_close($p) !== 0) stop('Komut başarısız; canlı veriler değiştirilerek aşılmamalı.');
}
function targetPath(string $root, string $relative): string {
    if (!preg_match('~^(app/|bootstrap/|config/|routes/|resources/|public/|database/migrations/|database/seeders/DemoLiveRoomSeeder\.php$|artisan$|composer\.(json|lock)$)~', $relative)
        || str_contains($relative, '..') || str_contains($relative, '\\')) stop('Geçersiz paket yolu.');
    $walk=$root;
    foreach (explode('/', $relative) as $part) {
        $walk .= '/'.$part;
        if (is_link($walk)) stop('Kaynak hedefi sembolik bağlantı: '.$relative);
    }
    return $walk;
}
$mode=$argv[1] ?? 'check';
$root=realpath($argv[2] ?? '');
if (PHP_VERSION_ID < 80200) stop('PHP 8.2 veya üzeri gerekli.');
if (!$root || !is_file($root.'/artisan') || !is_file($root.'/.env') || !is_file($root.'/vendor/autoload.php')) stop('Mevcut Laravel kökü/.env/vendor bulunamadı.');
if (!in_array($mode,['check','backup','copy','verify'],true)) stop('Geçersiz işlem.');
try {
    $manifest=json_decode(file_get_contents(__DIR__.'/manifest.json'),true,512,JSON_THROW_ON_ERROR);
    foreach ($manifest['files'] as $path=>$hash) {
        $destination=targetPath($root,$path);
        $file=__DIR__.'/payload/'.$path;
        if (is_link($file) || !is_file($file) || !hash_equals($hash,hash_file('sha256',$file))) stop('Paket dosyası eksik/değişmiş: '.$path);
        if ($mode==='check' && file_exists($destination) && !is_writable($destination)) stop('Dosya yazılamıyor: '.$path);
        if (in_array($mode,['check','copy'],true) && is_file($destination) && !in_array(hash_file('sha256',$destination),$manifest['allowed_existing_hashes'][$path] ?? [],true)) stop('Canlı dosya bilinen sürümlerden farklı: '.$path.'. Dosyayı zorla değiştirmeden birleştirilmiş paket gerekli.');
    }
    foreach (['pdo_mysql','mbstring','openssl','fileinfo','gd','dom','xml','ctype','tokenizer','curl'] as $ext) if (!extension_loaded($ext)) stop('PHP eklentisi eksik: '.$ext);
    if (!function_exists('proc_open')) stop('proc_open kapalı; video doğrulama ve yedek çalışamaz.');
    chdir($root);
    require $root.'/vendor/autoload.php';
    $app=require $root.'/bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
    $db=Illuminate\Support\Facades\DB::connection();
    $schema=$db->getSchemaBuilder();
    if (!in_array($db->getDriverName(),['mysql','mariadb'],true)) stop('Bu canlı kurulum MySQL/MariaDB içindir.');
    if (!$schema->hasTable('migrations')) stop('Canlı migration geçmişi bulunamadı.');
    if ($mode==='check' && $app->isDownForMaintenance()) stop('Uygulama zaten bakımda; önce mevcut bakım nedenini inceleyin.');
    $applied=$db->table('migrations')->pluck('migration')->all();
    $allowed=file(__DIR__.'/migrations.txt',FILE_IGNORE_NEW_LINES|FILE_SKIP_EMPTY_LINES);
    $pending=[];
    foreach ($manifest['baseline_migrations'] as $name) if (!in_array($name,$applied,true)) stop('Önce eski migration geçmişi/şeması incelenmeli: '.$name);
    foreach ($allowed as $filename) {
        if (!preg_match('/^2026_\d{2}_\d{2}_\d{6}_[a-z0-9_]+\.php$/D',$filename)
            || !isset($manifest['files']['database/migrations/'.$filename])
            || str_contains($filename,'reset_service_areas') || str_contains($filename,'default_session_price')) stop('Güvenli migration listesi geçersiz.');
        $name=pathinfo($filename,PATHINFO_FILENAME);
        if (in_array($name,$applied,true)) continue;
        $pending[]=$filename;
        if ($mode==='check') {
            foreach ($manifest['creates'][$filename] ?? [] as $table) if ($schema->hasTable($table)) stop('Migration kayıtsız, tablo zaten var: '.$table.' ('.$name.')');
            foreach ($manifest['unguarded_columns'][$filename] ?? [] as $table=>$columns) foreach ($columns as $column) {
                if ($schema->hasColumn($table,$column)) stop('Migration kayıtsız, sütun zaten var: '.$table.'.'.$column);
            }
        }
    }
    if ($mode==='check') {
        foreach ($db->select('SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = ?', ['BASE TABLE']) as $table) {
            if (strtolower((string)$table->ENGINE)!=='innodb') stop('Tutarlı otomatik yedek için tüm tablolar InnoDB olmalı; Plesk yedeği ile ayrı kurulum planı gerekli.');
        }
        foreach (['users','rooms','posts','post_comments','stories','direct_messages','direct_conversations','direct_conversation_participants','close_friends','user_follows','user_blocks'] as $table) if (!$schema->hasTable($table)) stop('Temel tablo eksik: '.$table);
        foreach (['storage','bootstrap/cache'] as $dir) if (!is_writable($root.'/'.$dir)) stop('Yazma izni gerekli: '.$dir);
        $finder=new Symfony\Component\Process\ExecutableFinder();
        if (!$finder->find('mysqldump') && !$finder->find('mariadb-dump')) stop('mysqldump/mariadb-dump bulunamadı.');
        $ffprobe=$finder->find((string)env('STORY_FFPROBE_BINARY','ffprobe'));
        echo 'Paket dosyası: '.count($manifest['files'])."\n";
        echo 'Çalıştırılacak bekleyen güvenli migration: '.count($pending)."\n";
        foreach ($pending as $file) echo '  '.$file."\n";
        echo $ffprobe ? "ffprobe bulundu.\n" : "NOT: ffprobe yok; pakette getID3 tabanlı MP4 doğrulaması mevcut. Composer bağımlılıkları kurulumda korunur/kurulur.\n";
        echo "CHECK OK — henüz kaynak veya veritabanı değiştirilmedi.\n";
    } elseif ($mode==='backup') {
        $backup=realpath($argv[3] ?? '');
        if (!$backup || str_starts_with($backup.'/', $root.'/') || is_link($backup)) stop('Yedek dizini uygulama dışında olmalı.');
        chmod($backup,0700);
        $config=$db->getConfig();
        $quote=fn($s)=>'"'.str_replace(["\\","\"","\n","\r"],["\\\\","\\\"","\\n","\\r"],(string)$s).'"';
        $credentials="[client]\nuser=".$quote($config['username'])."\npassword=".$quote($config['password'])."\n";
        if (!empty($config['unix_socket'])) $credentials.='socket='.$quote($config['unix_socket'])."\n";
        else $credentials.='host='.$quote($config['host'])."\nport=".(int)($config['port'] ?? 3306)."\n";
        $auth=$backup.'/mysql-private.cnf';
        file_put_contents($auth,$credentials); chmod($auth,0600);
        $finder=new Symfony\Component\Process\ExecutableFinder();
        $binary=$finder->find('mysqldump') ?? $finder->find('mariadb-dump');
        if (!$binary) stop('DB yedek aracı bulunamadı.');
        try {
            $p=proc_open([$binary,'--defaults-extra-file='.$auth,'--single-transaction','--quick','--skip-lock-tables','--hex-blob','--no-tablespaces','--routines','--events','--triggers','--result-file='.$backup.'/database.sql',$config['database']], [0=>['file','/dev/null','r'],1=>['file',$backup.'/dump.stdout','w'],2=>['file',$backup.'/dump.stderr','w']],$pipes);
            $success=is_resource($p) && proc_close($p)===0 && is_file($backup.'/database.sql') && filesize($backup.'/database.sql')>=100;
        } finally { if (is_file($auth)) unlink($auth); }
        if (!$success) stop('Veritabanı yedeği alınamadı. Özel dump.stderr dosyasını sunucuda inceleyin.');
        file_put_contents($backup.'/database.sha256',hash_file('sha256',$backup.'/database.sql')."  database.sql\n");
        echo "DB BACKUP OK\n";
    } elseif ($mode==='copy') {
        $backup=realpath($argv[3] ?? '');
        if (!$backup || !is_file($backup.'/database.sql') || !is_file($backup.'/application.tar.gz')) stop('Önce iki yedek alınmalı.');
        $envHash=hash_file('sha256',$root.'/.env');
        $added=[];
        foreach ($manifest['files'] as $path=>$hash) {
            $target=targetPath($root,$path);
            if (!is_file($target)) $added[]=$path;
            if (!is_dir(dirname($target)) && !mkdir(dirname($target),0755,true)) stop('Klasör oluşturulamadı: '.$path);
            $temp=$target.'.duyona-new';
            if (file_exists($temp) || is_link($temp)) stop('Önceki kurulum geçici dosyası var: '.$path);
            if (!copy(__DIR__.'/payload/'.$path,$temp)) stop('Dosya kopyalanamadı: '.$path);
            chmod($temp,0644);
            if (!hash_equals($hash,hash_file('sha256',$temp)) || !rename($temp,$target)) stop('Dosya uygulanamadı: '.$path);
        }
        file_put_contents($backup.'/added-files.json',json_encode($added,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES));
        if (!hash_equals($envHash,hash_file('sha256',$root.'/.env'))) stop('.env beklenmedik şekilde değişti.');
        echo "COPY OK — .env/storage/veritabanı dosyaları korunmuştur.\n";
    } else {
        if ($pending) stop('Güvenli migration listesinde bekleyen kayıtlar var.');
        foreach (app('router')->getRoutes() as $route) {
            $action=$route->getActionName();
            if (!str_contains($action,'@')) continue;
            [$class,$method]=explode('@',$action,2);
            if (!class_exists($class) || !method_exists($class,$method)) stop('Eksik rota hedefi: '.$action);
        }
        $required=['api/stories/publishing-capabilities'=>'GET','api/stories/uploads'=>'POST','api/stories/publish'=>'POST','api/stories/{story}/stickers/{sticker}'=>'GET','api/stories/{story}/stickers/{sticker}/answer'=>'PUT'];
        foreach ($required as $uri=>$method) {
            $found=false;
            foreach(app('router')->getRoutes() as $route) if ($route->uri()===$uri && in_array($method,$route->methods(),true)) $found=true;
            if (!$found) stop('Story rotası bulunamadı: '.$uri);
        }
        foreach (['story_uploads','story_publications','account_security_codes','favorite_room_managers','story_widget_responses'] as $table) if (!$schema->hasTable($table)) stop('Yeni tablo eksik: '.$table);
        if (!$schema->hasColumn('stories','interactions')) stop('Story interactions sütunu eksik.');
        foreach(['stories','story_uploads'] as $table) {
            $expiry=$db->selectOne("SHOW FULL COLUMNS FROM `$table` WHERE Field = 'expires_at'");
            if (!$expiry || str_contains(strtolower((string)$expiry->Extra),'on update')) stop('Story süre sütunu otomatik güncelleniyor: '.$table);
        }
        if (!class_exists(\getID3::class) && !app(App\Services\StoryMediaValidation::class)->probeBinary()) stop('MP4 doğrulaması hazır değil.');
        echo "VERIFY OK — kaynak/şema/rota kontrolü geçti. Canlı hesapla işlev testi ayrıca yapılmalı.\n";
    }
} catch (Throwable $e) {
    stop('Kontrol başarısız ('.get_class($e).'). Gizli .env değerlerini paylaşmadan sunucu günlüğünü inceleyin.');
}
