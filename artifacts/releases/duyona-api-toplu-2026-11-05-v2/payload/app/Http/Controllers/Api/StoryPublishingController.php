<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{User,UserBlock,CloseFriend,Story,StoryUpload,StoryPublication};
use App\Services\{StoryMediaValidation,StoryAccess,ContentModerationService};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Storage};
use Illuminate\Support\Str;
class StoryPublishingController extends Controller {
    private const KEY='required|string|max:160|regex:/^[A-Za-z0-9_-]+$/';
    public function capabilities(Request $r) {
        $id=(int)$r->user()->id;
        $blocked=UserBlock::where('blocker_id',$id)->pluck('blocked_user_id')->merge(UserBlock::where('blocked_user_id',$id)->pluck('blocker_id'));
        $close=CloseFriend::where('user_id',$id)->whereNotIn('friend_id',$blocked)->whereHas('friend')->count();
        return response()->json(['protocol_version'=>1,'widgets_version'=>\Illuminate\Support\Facades\Schema::hasTable('story_widget_responses')?1:0,'interactions_version'=>1,'text_mentions_version'=>1,'audience_update'=>true,'owner_id'=>$id,'max_bytes'=>StoryMediaValidation::MAX_BYTES,'max_items'=>10,'image_mimes'=>['image/jpeg','image/png'],'video_supported'=>app(StoryMediaValidation::class)->videoAvailable(),'audiences'=>[['value'=>'public','label'=>$r->user()->is_private_account?'Takipçiler':'Herkes'],['value'=>'close_friends','label'=>'Yakın Arkadaşlar']],'close_friends_count'=>$close,'close_friends_management'=>true]);
    }
    private function uploadData(StoryUpload $u): array { return ['id'=>$u->id,'owner_id'=>$u->user_id,'client_upload_id'=>$u->client_upload_id,'media_type'=>$u->media_type,'mime'=>$u->mime,'size'=>$u->size,'sha256'=>$u->sha256,'metadata'=>$u->metadata]; }
    public function uploaded(Request $r,string $key) { $u=StoryUpload::where('user_id',$r->user()->id)->where('client_upload_id',$key)->firstOrFail();abort_if(!$u->published_at&&$u->expires_at->isPast(),410,'Yükleme süresi doldu.');return response()->json($this->uploadData($u)); }
    public function upload(Request $r) {
        $data=$r->validate(['owner_id'=>'required|integer','client_upload_id'=>self::KEY,'media'=>'required|file|max:30720','cover'=>'nullable|file|max:5120']);
        abort_unless((int)$data['owner_id']===(int)$r->user()->id,403,'Oturum değişti. Doğru hesapla yeniden giriş yap.');
        $file=$r->file('media');$cover=$r->file('cover');$metadata=app(StoryMediaValidation::class)->validate($file,$cover);
        $sha=hash_file('sha256',$file->getRealPath());$coverSha=$cover?hash_file('sha256',$cover->getRealPath()):null;$created=[];
        try {
            $upload=DB::transaction(function()use($r,$data,$file,$cover,$metadata,$sha,$coverSha,&$created){
                User::whereKey($r->user()->id)->lockForUpdate()->firstOrFail();
                $existing=StoryUpload::where('user_id',$r->user()->id)->where('client_upload_id',$data['client_upload_id'])->first();
                if ($existing) { abort_unless(hash_equals($existing->sha256,$sha)&&$existing->cover_sha256===$coverSha,409,'Bu yükleme anahtarı farklı bir dosya için kullanıldı.');abort_unless(Storage::disk('local')->exists($existing->storage_path),410,'Yükleme dosyası artık mevcut değil.');return $existing; }
                $extension=$metadata['type']==='video'?'mp4':($metadata['mime']==='image/png'?'png':'jpg');
                $path='story-media/'.$r->user()->id.'/'.Str::uuid().'.'.$extension;
                $created[]=$path;$this->store($file,$path);
                $coverPath=null;
                if ($metadata['type']==='video') { $coverPath='story-media/'.$r->user()->id.'/'.Str::uuid().'.'.($metadata['cover_mime']==='image/png'?'png':'jpg');$created[]=$coverPath;$this->store($cover,$coverPath); }
                return StoryUpload::create(['user_id'=>$r->user()->id,'client_upload_id'=>$data['client_upload_id'],'storage_path'=>$path,'cover_path'=>$coverPath,'media_type'=>$metadata['type'],'mime'=>$metadata['mime'],'size'=>$file->getSize(),'sha256'=>$sha,'cover_sha256'=>$coverSha,'metadata'=>$metadata,'expires_at'=>now()->addDays(2)]);
            },3);
        } catch(\Throwable $e) { if ($created) Storage::disk('local')->delete($created);throw $e; }
        return response()->json($this->uploadData($upload),201);
    }
    private function store($file,string $path): void {
        $stream=fopen($file->getRealPath(),'rb');
        try { if (!$stream || !Storage::disk('local')->put($path,$stream,['visibility'=>'private'])) abort(507,'Sunucuda yeterli depolama alanı yok. Daha sonra dene.'); } finally { if(is_resource($stream))fclose($stream); }
    }
    public function receipt(Request $r,string $key) {
        $receipt=StoryPublication::where('user_id',$r->user()->id)->where('client_publish_id',$key)->firstOrFail();
        abort_unless($receipt->story_id&&$receipt->story,410,'Bu hikâye daha önce yayınlandı ve silindi.');
        return response()->json(['status'=>'published','publication_audience'=>$receipt->audience,'owner_id'=>$r->user()->id,'story_id'=>$receipt->story_id,'client_publish_id'=>$key,'story'=>$receipt->story]);
    }
    public function publish(Request $r) {
        $data=$r->validate(['owner_id'=>'required|integer','client_publish_id'=>self::KEY,'upload_id'=>'required|integer','sequence_id'=>'required|string|max:100|regex:/^[A-Za-z0-9_-]+$/','sequence_index'=>'required|integer|min:0|max:9','sequence_total'=>'required|integer|min:1|max:10','audience'=>'required|in:public,close_friends','caption'=>'nullable|string|max:4000']);
        abort_unless((int)$data['owner_id']===(int)$r->user()->id,403,'Oturum değişti. Doğru hesapla yeniden giriş yap.');
        abort_unless($data['sequence_index']<$data['sequence_total'],422,'Hikâye sırası geçersiz.');
        $interactions=app(\App\Services\StoryInteractions::class)->validate($r->input('interactions'));
        $hashFields=[$data['upload_id'],$data['sequence_id'],(int)$data['sequence_index'],(int)$data['sequence_total'],$data['audience'],$data['caption']??''];if($interactions!==null)$hashFields[]=$interactions;
        $hash=hash('sha256',json_encode($hashFields,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
        $duplicate=false;
        $receipt=DB::transaction(function()use($r,$data,$hash,$interactions,&$duplicate){
            User::whereKey($r->user()->id)->lockForUpdate()->firstOrFail();
            $old=StoryPublication::where('user_id',$r->user()->id)->where('client_publish_id',$data['client_publish_id'])->first();
            if ($old) { abort_unless(hash_equals($old->payload_hash,$hash),409,'Yayınlama isteği daha önce farklı içerikle kullanıldı.');abort_unless($old->story_id&&$old->story,410,'Bu hikâye daha önce yayınlandı ve silindi.');$duplicate=true;return $old; }
            $upload=StoryUpload::whereKey($data['upload_id'])->where('user_id',$r->user()->id)->lockForUpdate()->firstOrFail();
            abort_if($upload->published_at,409,'Bu medya zaten bir hikâyede yayınlandı.');
            abort_if($upload->expires_at->isPast(),410,'Yükleme süresi doldu. Medyayı yeniden hazırla.');
            abort_unless(Storage::disk('local')->exists($upload->storage_path)&&Storage::disk('local')->size($upload->storage_path)==$upload->size,422,'Yüklenen dosya eksik veya bozuk.');
            abort_unless(hash_equals($upload->sha256,hash_file('sha256',Storage::disk('local')->path($upload->storage_path))),422,'Yüklenen dosya doğrulanamadı.');
            if($upload->cover_path)abort_unless(Storage::disk('local')->exists($upload->cover_path)&&hash_equals($upload->cover_sha256,hash_file('sha256',Storage::disk('local')->path($upload->cover_path))),422,'Kapak görseli doğrulanamadı.');
            $prior=StoryPublication::where('user_id',$r->user()->id)->where('sequence_id',$data['sequence_id'])->get();
            abort_unless($prior->count()===(int)$data['sequence_index'],409,'Önce sıradaki hikâyenin yayınlanmasını tamamla.');
            if($prior->isNotEmpty())abort_unless($prior->every(fn($p)=>$p->sequence_total===$data['sequence_total']&&$p->audience===$data['audience']),409,'Devam eden paylaşımın sırası ve hedef kitlesi değiştirilemez.');
            $moderation=app(ContentModerationService::class)->moderate($data['caption']??'');
            if($moderation['blocked'])throw \Illuminate\Validation\ValidationException::withMessages(['caption'=>$moderation['reason']]);
            $story=Story::create(['user_id'=>$r->user()->id,'media_path'=>'pending','media_disk'=>'local','media_storage_path'=>$upload->storage_path,'cover_storage_path'=>$upload->cover_path,'media_type'=>$upload->media_type,'caption'=>$data['caption']??null,'interactions'=>$interactions,'audience'=>$data['audience'],'visibility'=>$data['audience'],'privacy'=>$data['audience'],'close_friends_only'=>$data['audience']==='close_friends','sequence_id'=>$data['sequence_id'],'sequence_index'=>$data['sequence_index'],'expires_at'=>now()->addDay()]);
            $story->update(['media_path'=>'api/stories/'.$story->id.'/media']);$upload->update(['published_at'=>now()]);
            return StoryPublication::create(['user_id'=>$r->user()->id,'upload_id'=>$upload->id,'story_id'=>$story->id,'client_publish_id'=>$data['client_publish_id'],'payload_hash'=>$hash,'sequence_id'=>$data['sequence_id'],'sequence_index'=>$data['sequence_index'],'sequence_total'=>$data['sequence_total'],'audience'=>$data['audience']]);
        },3);
        return response()->json(['status'=>'published','publication_audience'=>$receipt->audience,'owner_id'=>$r->user()->id,'story_id'=>$receipt->story_id,'client_publish_id'=>$receipt->client_publish_id,'story'=>$receipt->story],$duplicate?200:201);
    }
    public function media(Request $r,Story $story,string $kind='media') {
        abort_unless(app(StoryAccess::class)->canView((int)$r->user()->id,$story),403,'Bu hikâyeyi görüntüleme iznin yok.');
        $disk=$story->media_disk==='local'?'local':'public';
        $path=$kind==='cover'?$story->cover_storage_path:($story->media_storage_path?:preg_replace('#^/?storage/#','',$story->getRawOriginal('media_path')));
        abort_unless(is_string($path)&&!str_contains($path,'..')&&preg_match('#^(story-media|stories)/#',$path)&&Storage::disk($disk)->exists($path),404);
        return response()->file(Storage::disk($disk)->path($path),['Cache-Control'=>'private, no-store, max-age=0','X-Content-Type-Options'=>'nosniff','Content-Disposition'=>'inline']);
    }
}
