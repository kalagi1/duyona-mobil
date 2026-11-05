<?php
namespace App\Services;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Process\{Process,ExecutableFinder};
class StoryMediaValidation {
    public const MAX_BYTES=31457280;
    public function probeBinary(): ?string { return function_exists('proc_open') ? (new ExecutableFinder())->find(config('story_publishing.ffprobe','ffprobe')) : null; }
    public function videoAvailable(): bool { return class_exists(\getID3::class) || (bool)$this->probeBinary(); }
    /** PHP fallback inspects the MP4 container; it does not decode every frame. */
    private function inspectMp4(string $path): array {
        if (!class_exists(\getID3::class)) abort(503,'Sunucuda video doğrulaması hazır değil.');
        // Reject truncated/oversized atoms before the metadata parser allocates memory.
        $handle=fopen($path,'rb'); $size=filesize($path); $offset=0; $moov=0; $mdat=0; $ftyp=0; $count=0;
        if (!$handle) $this->reject('media','Video okunamadı.');
        try {
            while ($offset<$size) {
                if (++$count>10000 || $size-$offset<8) $this->reject('media','MP4 dosyası eksik veya bozuk.');
                fseek($handle,$offset); $header=fread($handle,8); $length=unpack('N',substr($header,0,4))[1]; $type=substr($header,4,4); $headerSize=8;
                if ($length===1) {
                    if ($size-$offset<16) $this->reject('media','MP4 başlığı eksik.');
                    $large=unpack('Nhigh/Nlow',fread($handle,8));
                    if ($large['high']!==0) $this->reject('media','MP4 boyutu geçersiz.');
                    $length=$large['low']; $headerSize=16;
                } elseif ($length===0) $length=$size-$offset;
                if ($length<$headerSize || $offset+$length>$size) $this->reject('media','MP4 dosyası eksik veya bozuk.');
                if ($type==='moov') { $moov++; if ($length>2097152) $this->reject('media','Video metadata boyutu desteklenmiyor.'); }
                if ($type==='mdat' && $length>$headerSize) $mdat++;
                if ($type==='ftyp') $ftyp++;
                if ($type==='moof') $this->reject('media','Parçalı MP4 yerine editörden dışa aktarılmış video gerekli.');
                $offset+=$length;
            }
        } finally { fclose($handle); }
        if ($moov!==1 || $ftyp!==1 || !$mdat) $this->reject('media','Tam bir MP4 dosyası gerekli.');
        try {
            $parser=new \getID3(); $parser->options_audiovideo_quicktime_ReturnAtomData=true;
            $info=$parser->analyze($path);
        } catch (\Throwable $e) { $this->reject('media','MP4 bilgileri okunamadı.'); }
        if (!empty($info['error']) || ($info['fileformat']??'')!=='mp4') $this->reject('media','MP4 bilgileri geçersiz.');
        $tracks=array_values(array_filter($info['quicktime']['moov']['subatoms']??[],fn($atom)=>($atom['name']??'')==='trak'));
        $videoCount=0; $audioCount=0;
        foreach ($tracks as $track) {
            $handlers=$this->atoms($track,'hdlr'); $descriptions=$this->atoms($track,'stsd');
            $type=$handlers[0]['component_subtype']??'';
            $formats=array_column($descriptions[0]['sample_description_table']??[],'data_format');
            if ($type==='vide') { $videoCount++; if ($formats!==['avc1']) $this->reject('media','Yalnız H.264 video destekleniyor.'); }
            elseif ($type==='soun') { $audioCount++; if ($formats!==['mp4a']) $this->reject('media','Yalnız AAC ses destekleniyor.'); }
            else $this->reject('media','Desteklenmeyen MP4 parçası.');
        }
        $duration=(float)($info['playtime_seconds']??0); $width=(int)($info['video']['resolution_x']??0); $height=(int)($info['video']['resolution_y']??0);
        if ($videoCount!==1 || $audioCount>1 || ($info['video']['fourcc']??'')!=='avc1' || ($audioCount && !str_contains((string)($info['audio']['codec']??''),'AAC'))
            || !is_finite($duration) || $duration<=0 || $width<1 || $height<1 || $width*$height>4194304 || (int)($info['quicktime']['video']['frame_count']??0)<1)
            $this->reject('media','H.264/AAC video veya kare bilgisi geçersiz.');
        return ['width'=>$width,'height'=>$height,'duration_ms'=>(int)round($duration*1000),'has_audio'=>$audioCount===1,'codec'=>'h264','validation'=>'mp4_metadata'];
    }
    private function atoms(array $parent,string $name): array {
        $found=[];
        foreach ($parent['subatoms']??[] as $child) { if (($child['name']??'')===$name) $found[]=$child; $found=array_merge($found,$this->atoms($child,$name)); }
        return $found;
    }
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
        $binary=$this->probeBinary();
        if (!$binary) {
            $video=$this->inspectMp4($file->getRealPath());
            if (!$cover || !$cover->isValid() || $cover->getSize()>5242880) $this->reject('cover','Video için geçerli bir kapak görseli gerekli.');
            $image=$this->image($cover,'cover');
            if ($image['width']!==$video['width'] || $image['height']!==$video['height']) $this->reject('cover','Video ve kapak boyutları eşleşmiyor.');
            return ['type'=>'video','mime'=>'video/mp4',...$video,'cover_mime'=>$image['mime']];
        }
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
