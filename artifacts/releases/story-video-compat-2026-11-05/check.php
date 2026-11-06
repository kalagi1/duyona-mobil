<?php
if (PHP_SAPI!=='cli') {http_response_code(404);exit;}
ini_set('display_errors','0');
$root=realpath($argv[1]??'');
if (!$root || !is_file($root.'/.env') || !is_file($root.'/vendor/autoload.php')) {fwrite(STDERR,"Laravel kökü bulunamadı.\n");exit(1);}
try {
 require $root.'/vendor/autoload.php';
 $app=require $root.'/bootstrap/app.php';$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
 require __DIR__.'/payload/app/Services/StoryMediaValidation.php';
 config(['story_publishing.ffprobe'=>'/not-installed/ffprobe']);
 $validator=new App\Services\StoryMediaValidation();
 if (!$validator->videoAvailable()) throw new RuntimeException('getID3');
 $video=new Illuminate\Http\UploadedFile(__DIR__.'/sample.mp4','sample.mp4','video/mp4',null,true);
 $cover=new Illuminate\Http\UploadedFile(__DIR__.'/sample.jpg','sample.jpg','image/jpeg',null,true);
 $result=$validator->validate($video,$cover);
 if (($result['validation']??'')!=='mp4_metadata' || !$result['has_audio'] || $result['width']!==1080 || $result['height']!==1920) throw new RuntimeException('metadata');
 echo "PHP VIDEO CHECK OK: H.264/AAC, 1080x1920; ffprobe olmadan doğrulandı. Veritabanına kayıt yapılmadı.\n";
} catch (Throwable $e) {fwrite(STDERR,'STOP: PHP video kontrolü başarısız ('.get_class($e)."). Canlı dosyalar değiştirilmedi.\n");exit(1);}
