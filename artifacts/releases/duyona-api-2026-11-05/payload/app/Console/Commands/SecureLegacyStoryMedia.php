<?php
namespace App\Console\Commands;
use App\Models\Story;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\{DB,Storage};
use Illuminate\Support\Str;
class SecureLegacyStoryMedia extends Command {
    protected $signature='stories:secure-legacy-media';
    protected $description='Move owned legacy Story files out of public storage without deleting Story records or media bytes';
    public function handle(): int {
        $failed=0;
        Story::orderBy('id')->chunkById(100,function($stories)use(&$failed){foreach($stories as $story){
            $old=preg_replace('#^/?storage/#','',(string)$story->getRawOriginal('media_path'));
            if(!str_starts_with($old,'stories/')) { if($story->media_disk!=='local'){$this->error("Story {$story->id}: unsupported legacy source");$failed++;} continue; }
            try {
                if(!Storage::disk('public')->exists($old)){if($story->media_disk!=='local')throw new \RuntimeException('Missing source');continue;}
                $source=Storage::disk('public')->path($old);$sha=hash_file('sha256',$source);
                $path=$story->media_storage_path?:'story-media/'.$story->user_id.'/'.Str::uuid().'.'.pathinfo($old,PATHINFO_EXTENSION);
                if(!Storage::disk('local')->exists($path)){
                    $stream=fopen($source,'rb');try{$ok=Storage::disk('local')->put($path,$stream,['visibility'=>'private']);}finally{if(is_resource($stream))fclose($stream);}
                    if(!$ok)throw new \RuntimeException('Private copy failed');
                }
                if(!hash_equals($sha,hash_file('sha256',Storage::disk('local')->path($path))))throw new \RuntimeException('Copy checksum mismatch');
                DB::transaction(fn()=>Story::whereKey($story->id)->update(['media_disk'=>'local','media_storage_path'=>$path]));
                if(!Storage::disk('public')->delete($old))throw new \RuntimeException('Could not revoke public file');
                $this->line("Story {$story->id}: protected");
            }catch(\Throwable $e){$failed++;$this->error("Story {$story->id}: ".$e->getMessage());}
        }});
        return $failed?self::FAILURE:self::SUCCESS;
    }
}
