<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Story,StoryWidgetResponse};
use App\Services\{StoryAccess,StoryWidgets,ContentModerationService};
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Validator};
class StoryWidgetController extends Controller {
 private function widget(Story $story,string $sticker): array {
  foreach(($story->interactions['items']??[])as$item)if(($item['id']??null)===$sticker&&($item['kind']??null)==='sticker'&&in_array($item['content']['kind']??null,StoryWidgets::KINDS,true))return $item['content'];
  abort(404,'Sticker bulunamadı.');
 }
 private function active(Story $story): bool {return !$story->moderated_at&&$story->created_at&&$story->created_at->lte(now())&&$story->expires_at&&$story->expires_at->isFuture()&&$story->created_at->copy()->addDay()->isFuture();}
 private function authorizeRead(Request $r,Story $story): bool {
  $own=(int)$r->user()->id===(int)$story->user_id;
  abort_unless($own||($this->active($story)&&app(StoryAccess::class)->canView((int)$r->user()->id,$story)),403);
  return $own;
 }
 public function show(Request $r,Story $story,string $sticker){
  $own=$this->authorizeRead($r,$story);$c=$this->widget($story,$sticker);
  abort_if($r->boolean('results')&&!$own,403);
  return response()->json($this->state($r,$story,$sticker,$c,$own))->header('Cache-Control','private, no-store');
 }
 public function answer(Request $r,Story $story,string $sticker){
  $created=false;
  $data=DB::transaction(function()use($r,$story,$sticker,&$created){
   $story=Story::whereKey($story->id)->lockForUpdate()->firstOrFail();
   abort_unless($this->active($story),410,'Hikâyenin süresi doldu.');
   $own=$this->authorizeRead($r,$story);
   $c=$this->widget($story,$sticker);$kind=$c['kind'];abort_if($kind==='countdown',422,'Geri sayım yanıt kabul etmez.');
   if($kind==='question'&&!$own)abort_unless(app(StoryAccess::class)->canReply((int)$r->user()->id,$story),403,'Bu hikâyede soru yanıtları kapalı.');
   $rules=match($kind){'poll'=>['answer'=>'required|array:optionId','answer.optionId'=>'required|string'], 'question'=>['answer'=>'required|array:text','answer.text'=>'required|string|max:500'], 'slider'=>['answer'=>'required|array:value','answer.value'=>'required|numeric|between:0,1']};
   $answer=Validator::make($r->all(),$rules)->validate()['answer'];$fields=[];
   if($kind==='poll'){abort_unless(in_array($answer['optionId'],array_column($c['options'],'id'),true),422);$fields=['option_id'=>$answer['optionId']];}
   if($kind==='question'){$answer['text']=trim($answer['text']);abort_if(strlen(mb_convert_encoding($answer['text'],'UTF-16LE','UTF-8'))/2>500,422,'Yanıt çok uzun.');abort_if($answer['text']==='',422);$moderation=app(ContentModerationService::class)->moderate($answer['text']);abort_if($moderation['blocked'],422,$moderation['reason']);$fields=['answer_text'=>$answer['text']];}
   if($kind==='slider'){$answer['value']=round((float)$answer['value'],4);$fields=['slider_value'=>$answer['value']];}
   $query=StoryWidgetResponse::where('story_id',$story->id)->where('sticker_id',$sticker)->where('user_id',$r->user()->id);
   $existing=$query->first();
   if($existing)abort_unless($existing->answer()===$answer,409,'Bu sticker için yanıtın zaten kaydedilmiş.');
   else{$response=StoryWidgetResponse::create([...$fields,'story_id'=>$story->id,'sticker_id'=>$sticker,'user_id'=>$r->user()->id,'kind'=>$kind]);app(\App\Services\StoryNotifications::class)->enqueue($story,'widget',(int)$r->user()->id,(int)$story->user_id,'widget:'.$response->id,['response_id'=>$response->id,'sticker_id'=>$sticker]);$created=true;}
   return $this->state($r,$story,$sticker,$c,$own);
  },3);
  return response()->json($data,$created?201:200)->header('Cache-Control','private, no-store');
 }
 private function state(Request $r,Story $story,string $sticker,array $c,bool $own): array {
  $query=StoryWidgetResponse::where('story_id',$story->id)->where('sticker_id',$sticker);
  $mine=(clone $query)->where('user_id',$r->user()->id)->first();$reveal=$own||$mine!==null;
  $out=['story_id'=>$story->id,'sticker_id'=>$sticker,'kind'=>$c['kind'],'server_now'=>now()->toISOString(),'active'=>$this->active($story),'can_respond'=>$this->active($story)&&$c['kind']!=='countdown'&&!$mine,'mine'=>$mine?->answer(),'count'=>$reveal?(clone $query)->count():null];
  if($c['kind']==='question'&&!$own&&!app(StoryAccess::class)->canReply((int)$r->user()->id,$story))$out['can_respond']=false;
  if($reveal&&$c['kind']==='poll')$out['options']=(object)(clone $query)->selectRaw('option_id, COUNT(*) as votes')->groupBy('option_id')->pluck('votes','option_id')->map(fn($n)=>(int)$n)->all();
  if($reveal&&$c['kind']==='slider')$out['average']=(clone $query)->avg('slider_value');
  if($own&&$r->boolean('results')){
   $cursor=$r->validate(['cursor'=>'sometimes|integer|min:0'])['cursor']??0;
   $rows=(clone $query)->where('id','>',$cursor)->with('user:id,name,username,avatar_url,profile_image')->orderBy('id')->limit(51)->get();
   $out['next_cursor']=$rows->count()>50?$rows[49]->id:null;
   $out['responses']=$rows->take(50)->map(fn($row)=>['id'=>$row->id,'user'=>$row->user?['id'=>$row->user->id,'name'=>$row->user->name,'username'=>$row->user->username,'avatar_url'=>$row->user->avatar_url,'profile_image'=>$row->user->profile_image]:null,'answer'=>$row->answer(),'created_at'=>$row->created_at->toISOString()])->values();
  }
  return $out;
 }
}
