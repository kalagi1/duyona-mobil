<?php
namespace App\Console\Commands;
use App\Models\{StoryUpload,StoryPublication};
use Illuminate\Console\Command;
use Illuminate\Support\Facades\{DB,Storage};
class PrunePendingStoryUploads extends Command {
    protected $signature='stories:prune-uploads';
    protected $description='Remove expired, unpublished private upload files only';
    public function handle(): int {
        StoryUpload::whereNull('published_at')->where('expires_at','<',now())->chunkById(100,function($items){foreach($items as $item)DB::transaction(function()use($item){
            $upload=StoryUpload::whereKey($item->id)->lockForUpdate()->first();
            if(!$upload||$upload->published_at||$upload->expires_at->isFuture()||StoryPublication::where('upload_id',$upload->id)->exists())return;
            if(!Storage::disk('local')->delete(array_values(array_filter([$upload->storage_path,$upload->cover_path]))))throw new \RuntimeException('Upload cleanup failed');
            $upload->delete();
        });});return self::SUCCESS;
    }
}
