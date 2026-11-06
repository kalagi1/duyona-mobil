DUYONA KEŞFET + PLANLI ODA HOTFIX

Canlıda hemen uygulanacak backend dosyaları:

1) backend/app/Http/Controllers/Api/PostController.php
   Sunucudaki: app/Http/Controllers/Api/PostController.php

2) backend/app/Http/Controllers/Api/RoomController.php
   Sunucudaki: app/Http/Controllers/Api/RoomController.php

3) backend/routes/api.php
   Sunucudaki: routes/api.php

Plesk Dosya Yöneticisi ile bu üç dosyayı aynı yolların üzerine yükleyin.
Bu düzeltme için composer install veya veritabanı migration çalıştırmak gerekmez.

routes/api.php değiştiği için dosyalar yüklendikten sonra Laravel önbelleğini mutlaka
temizleyin. Plesk Laravel Toolkit üzerinden Clear Cache kullanın veya çalıştırabiliyorsanız
php artisan optimize:clear komutunu çalıştırın. PHP OPcache nedeniyle gecikirse Plesk'te
PHP'yi yeniden başlatın.

mobile/app/components/Rooms.jsx bir sonraki mobil build içindir. Planlı oda API isteği
bozulursa artık sessizce boş liste göstermeyip yükleme hatası gösterecektir.
