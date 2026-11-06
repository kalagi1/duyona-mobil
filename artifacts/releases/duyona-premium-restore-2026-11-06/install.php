<?php
// No credentials or user data are included in this release.
declare(strict_types=1);
function stop(string $message): never { fwrite(STDERR, $message."\n"); exit(1); }
$target = realpath($argv[1] ?? '');
if (!$target || !is_file($target.'/artisan') || !is_file($target.'/.env')) stop('Laravel API dizini bulunamadi.');
$manifest = json_decode(file_get_contents(__DIR__.'/SHA256-MANIFEST.json'), true, 512, JSON_THROW_ON_ERROR);
foreach ($manifest as $file => $hash) {
    if (!is_file(__DIR__.'/'.$file) || !hash_equals($hash, hash_file('sha256', __DIR__.'/'.$file))) stop('Paket dogrulanamadi: '.$file);
}
require $target.'/vendor/autoload.php';
$env = Dotenv\Dotenv::parse(file_get_contents($target.'/.env'));
if (empty($env['REVENUECAT_SECRET_KEY']) && !getenv('REVENUECAT_SECRET_KEY')) {
    stop('Once API .env dosyasina REVENUECAT_SECRET_KEY=... ekle. RevenueCat gizli API anahtari gerekir; Apple public SDK anahtari kullanma. Anahtari sohbetle paylasma.');
}
$files = array_keys(array_filter($manifest, fn ($hash, $path) => str_starts_with($path, 'backend/'), ARRAY_FILTER_USE_BOTH));
foreach ($files as $file) {
    passthru(escapeshellarg(PHP_BINARY).' -l '.escapeshellarg(__DIR__.'/'.$file), $exit);
    if ($exit) stop('PHP syntax kontrolu basarisiz.');
}
if (($argv[2] ?? '') === '--check') { echo "CHECK PASSED. Dosyalar ve anahtar tanimi uygun; canli dogrulama henuz yapilmadi.\n"; exit; }
$backup = dirname($target).'/duyona-ozel-yedekler/premium-restore-'.date('Ymd-His').'-'.getmypid();
if (!mkdir($backup, 0700, true)) stop('Yedek dizini olusturulamadi.');
$destinations = array_map(fn ($file) => substr($file, strlen('backend/')), $files);
$destinations[] = 'routes/api.php';
foreach ($destinations as $file) {
    if (!is_file($target.'/'.$file)) continue;
    @mkdir($backup.'/'.dirname($file), 0700, true);
    if (!copy($target.'/'.$file, $backup.'/'.$file)) stop('Yedek alinamadi: '.$file);
}
function artisan(string $command): void {
    passthru(escapeshellarg(PHP_BINARY).' artisan '.$command, $exit);
    if ($exit) stop('Kurulum durdu: artisan '.$command.'. Yedek dizinini incele; uygulama bakimda kalmis olabilir.');
}
chdir($target);
echo 'Backup: '.$backup."\n";
artisan('down --retry=60');
foreach ($files as $file) {
    $destination = $target.'/'.substr($file, strlen('backend/'));
    if (!copy(__DIR__.'/'.$file, $destination)) stop('Dosya kopyalanamadi: '.$destination);
}
$routes = file_get_contents($target.'/routes/api.php');
if (!str_contains($routes, 'premium-revenuecat.php')) {
    // Append only the two dedicated routes; preserve every existing API route.
    $append = (str_ends_with(rtrim($routes), '?>') ? "\n<?php\n" : "\n")."require __DIR__.'/premium-revenuecat.php';\n";
    if (file_put_contents($target.'/routes/api.php', $append, FILE_APPEND) === false) stop('API rotasi eklenemedi.');
}
artisan('optimize:clear');
artisan('config:cache');
artisan('route:list --path=premium/revenuecat');
artisan('queue:restart');
artisan('up');
echo "Premium restore update complete. Yeni mobil surumde Satin alimlari geri yukle secenegini kullan.\n";
