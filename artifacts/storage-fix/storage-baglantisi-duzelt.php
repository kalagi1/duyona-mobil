<?php
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');

$target = dirname(__DIR__) . '/storage/app/public';
$link = __DIR__ . '/storage';

if (basename(__DIR__) !== 'public' || !is_dir($target)) {
    http_response_code(400);
    exit("Bu dosyayı api.duyona.com/public içine yükleyin. storage/app/public klasörü de mevcut olmalı. Hiçbir değişiklik yapılmadı.");
}
if (@is_link($link) || @file_exists($link)) {
    http_response_code(409);
    exit("public/storage hâlâ mevcut. Dosya yöneticisinde önce adını storage-eski olarak değiştirin. Hiçbir dosya silinmedi.");
}
if (!function_exists('symlink')) {
    http_response_code(500);
    exit("Hosting symlink işlevini kapatmış. Destekten public/storage bağlantısını ../storage/app/public hedefine oluşturmasını isteyin.");
}
if (!@symlink('../storage/app/public', $link)) {
    http_response_code(500);
    exit("Bağlantı oluşturulamadı. public/storage adının boş ve public dizininin yazılabilir olduğunu kontrol edin. Olmazsa hosting desteğinden bağlantıyı oluşturmasını isteyin.");
}
clearstatcache(true, $link);
if (!is_dir($link)) {
    http_response_code(500);
    exit("Bağlantı oluşturuldu ancak hedefe erişilemiyor. Hosting desteği storage/app/public yolunun gerçek hedefini ve erişim izinlerini kontrol etmeli.");
}
echo "Storage bağlantısı düzeltildi. Uygulamayı tekrar deneyin.\n";
if (@unlink(__FILE__)) {
    echo "Geçici düzeltme dosyası kendini kaldırdı. storage-eski olduğu gibi korundu.";
} else {
    echo "Şimdi dosya yöneticisinden yalnızca storage-baglantisi-duzelt.php dosyasını silin. storage-eski olduğu gibi korundu.";
}
