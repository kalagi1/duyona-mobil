<?php
declare(strict_types=1);
function stop(string $message): never { fwrite(STDERR,$message."\n");exit(1); }
$target=realpath($argv[1] ?? '');
if (!$target || !is_file($target.'/artisan') || !is_file($target.'/.env')) stop('Laravel API dizini bulunamadi.');
$manifest=json_decode(file_get_contents(__DIR__.'/SHA256-MANIFEST.json'),true,512,JSON_THROW_ON_ERROR);
foreach($manifest as $file=>$hash) if(!is_file(__DIR__.'/'.$file)||!hash_equals($hash,hash_file('sha256',__DIR__.'/'.$file)))stop('Paket bozuk: '.$file);
require $target.'/vendor/autoload.php';
$env=Dotenv\Dotenv::parse(file_get_contents($target.'/.env'));
foreach(['APPLE_IAP_ISSUER_ID','APPLE_IAP_KEY_ID','APPLE_IAP_PRIVATE_KEY_PATH'] as $key) if(empty($env[$key]))stop('API .env icinde eksik: '.$key.'. README.txt adimlarini tamamla; RevenueCat anahtari gerekmiyor.');
$keyPath=realpath($env['APPLE_IAP_PRIVATE_KEY_PATH']);
if(!$keyPath || !is_readable($keyPath))stop('Apple .p8 dosyasi okunamiyor. APPLE_IAP_PRIVATE_KEY_PATH mutlak yol olmali.');
if(str_starts_with($keyPath,$target.'/'))stop('Apple .p8 anahtarini API dizininin disina tasi; webden erisilebilir bir yere koyma.');
$key=openssl_pkey_get_private(file_get_contents($keyPath));
$details=$key?openssl_pkey_get_details($key):false;
if(($details['ec']['curve_name']??'')!=='prime256v1')stop('Apple In-App Purchase .p8 anahtari gecersiz.');
$process=new Symfony\Component\Process\Process(['openssl','version']);$process->setTimeout(5)->run();
if(!$process->isSuccessful())stop('Sunucuda openssl komutu gerekli.');
$files=array_keys(array_filter($manifest,fn($hash,$file)=>str_starts_with($file,'backend/'),ARRAY_FILTER_USE_BOTH));
foreach($files as $file)if(str_ends_with($file,'.php')){passthru(escapeshellarg(PHP_BINARY).' -l '.escapeshellarg(__DIR__.'/'.$file),$exit);if($exit)stop('PHP syntax kontrolu basarisiz.');}
if(($argv[2]??'')==='--check'){echo "CHECK PASSED. Anahtar formati ve dosyalar uygun. Apple canli API erisimi henuz test edilmedi.\n";exit;}
$backup=dirname($target).'/duyona-ozel-yedekler/apple-premium-'.gmdate('Ymd-His').'-'.getmypid();
if(!mkdir($backup,0700,true))stop('Yedek dizini olusturulamadi.');
foreach([...array_map(fn($file)=>substr($file,8),$files),'routes/api.php','routes/console.php','.env'] as $file){
 if(!is_file($target.'/'.$file))continue;
 @mkdir($backup.'/'.dirname($file),0700,true);
 if(!copy($target.'/'.$file,$backup.'/'.$file))stop('Yedek alinamadi: '.$file);
 chmod($backup.'/'.$file,0600);
}
function artisan(string $command):void {passthru(escapeshellarg(PHP_BINARY).' artisan '.$command,$exit);if($exit)stop('Kurulum durdu: artisan '.$command.'. Yedegi incele; uygulama bakimda kalmis olabilir.');}
chdir($target);echo 'Backup: '.$backup."\n";artisan('down --retry=60');
foreach($files as $file){$destination=$target.'/'.substr($file,8);if(!is_dir(dirname($destination)))mkdir(dirname($destination),0755,true);if(!copy(__DIR__.'/'.$file,$destination))stop('Dosya kopyalanamadi: '.$destination);}
foreach(['routes/api.php'=>"require __DIR__.'/apple-premium.php';",'routes/console.php'=>"\\Illuminate\\Support\\Facades\\Schedule::command('premium:refresh-apple')->everyFifteenMinutes()->withoutOverlapping();"] as $file=>$line){
 $contents=file_get_contents($target.'/'.$file);
 $marker=$file==='routes/api.php'?'apple-premium.php':'premium:refresh-apple';
 if(!str_contains($contents,$marker)){
  $prefix=str_ends_with(rtrim($contents),'?>')?"\n<?php\n":"\n";
  if(file_put_contents($target.'/'.$file,$prefix.$line."\n",FILE_APPEND)===false)stop('Rota/scheduler eklenemedi.');
 }
}
// Freeze legacy receipt eligibility at the first deployment. New purchases must
// contain the server-issued appAccountToken; repeat installs preserve this cutoff.
if(!isset($env['APPLE_PREMIUM_LEGACY_BEFORE'])){
 if(file_put_contents($target.'/.env',"\nAPPLE_PREMIUM_LEGACY_BEFORE=".gmdate('Y-m-d\TH:i:s\Z')."\n",FILE_APPEND)===false)stop('Legacy gecis tarihi kaydedilemedi.');
}
artisan('optimize:clear');artisan('config:cache');
// Run only this additive migration, not unrelated pending production migrations.
artisan('migrate --path=database/migrations/2026_11_06_200000_create_apple_premium_subscriptions.php --force');
artisan('route:list --path=premium/apple');artisan('queue:restart');artisan('up');
echo "Apple Premium backend installed. Yeni mobil surumu ac ve Satin alimlari geri yukle secenegini kullan.\n";
echo "Bildirim URL: https://api.duyona.com/api/premium/apple/notifications\n";
echo "Mevcut scheduler cronunu kontrol et. Otomatik dogrulama icin schedule:run dakikada bir calismali.\n";
