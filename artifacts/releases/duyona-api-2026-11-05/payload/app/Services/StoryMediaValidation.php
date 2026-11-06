<?php
namespace App\Services;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\{Process,ExecutableFinder};
class StoryMediaValidation {
    public const MAX_BYTES=31457280;
    public function probeBinary(): ?string { return (new ExecutableFinder())->find(config('story_publishing.ffprobe','ffprobe')); }
    private function reject(string $field,string $message): never { throw ValidationException::withMessages([$field=>$message]); }
    public function image(UploadedFile $file,string $field='media'): array {
        $size=@getimagesize($file->getRealPath());
        if (!$size || !in_array($size['mime']??'',['image/jpeg','image/png'],true) || $size[0]*$size[1]>4194304) $this->reject($field,'JPEG/PNG görseli geçersiz veya boyutları çok büyük.');
        $decoded=@imagecreatefromstring(file_get_contents($file->getRealPath()));
        if (!$decoded) $this->reject($field,'Görsel dosyası çözümlenemedi.'); imagedestroy($decoded);
        return ['width'=>$size[0],'height'=>$size[1],'mime'=>$size['mime']];
    }
    public function validate(UploadedFile $file,?UploadedFile $cover): array {
        if (!$file->isValid() || $file->getSize()<1 || $file->getSize()>self::MAX_BYTES) $this->reject('media','Dosya boş veya 30 MB sınırını aşıyor.');
        $mime=$file->getMimeType();
        if (in_array($mime,['image/jpeg','image/png'],true)) return ['type'=>'image',...$this->image($file)];
        if (!in_array($mime,['video/mp4','application/mp4'],true)) $this->reject('media','Yalnızca JPEG, PNG ve H.264 MP4 paylaşılabilir.');
        $binary=$this->probeBinary(); if (!$binary) abort(503,'Sunucuda video doğrulaması hazır değil. Fotoğraf paylaşabilir veya daha sonra deneyebilirsin.');
        $probe=new Process([$binary,'-v','error','-count_frames','-show_streams','-show_format','-of','json',$file->getRealPath()]); $probe->setTimeout(30);
        try { $probe->run(); $data=json_decode($probe->getOutput(),true,512,JSON_THROW_ON_ERROR); } catch(\Throwable $e) { $this->reject('media','Video işlenemedi veya doğrulama süresi doldu.'); }
        if (!$probe->isSuccessful() || trim($probe->getErrorOutput())!=='') $this->reject('media','Video bozuk veya codec desteklenmiyor.');
        $videos=array_values(array_filter($data['streams']??[],fn($s)=>($s['codec_type']??'')==='video'));$audio=array_values(array_filter($data['streams']??[],fn($s)=>($s['codec_type']??'')==='audio'));
        $v=$videos[0]??[];$duration=(float)($data['format']['duration']??0);
        if (count($videos)!==1 || ($v['codec_name']??'')!=='h264' || (int)($v['nb_read_frames']??0)<1 || $duration<=0 || ($v['width']??0)*($v['height']??0)>4194304 || count($audio)>1 || array_filter($audio,fn($s)=>($s['codec_name']??'')!=='aac')) $this->reject('media','H.264/AAC video veya kare bilgisi geçersiz.');
        if (!$cover || !$cover->isValid() || $cover->getSize()>5242880) $this->reject('cover','Video için geçerli bir kapak görseli gerekli.');
        $image=$this->image($cover,'cover');if ($image['width']!==$v['width'] || $image['height']!==$v['height']) $this->reject('cover','Video ve kapak boyutları eşleşmiyor.');
        return ['type'=>'video','mime'=>'video/mp4','width'=>$v['width'],'height'=>$v['height'],'duration_ms'=>(int)round($duration*1000),'has_audio'=>count($audio)>0,'codec'=>'h264','cover_mime'=>$image['mime']];
    }
}
