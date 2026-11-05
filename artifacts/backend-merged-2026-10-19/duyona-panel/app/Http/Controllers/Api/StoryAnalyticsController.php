<?php
namespace App\Http\Controllers\Api;
use App\Http\Controllers\Controller;
use App\Models\{Story,StoryView,StoryLike,StoryWidgetResponse,DirectMessage,UserBlock};
use App\Services\StoryAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\{DB,Schema};
class StoryAnalyticsController extends Controller {
 public function record(Request $r,Story $story){
  $data=$r->validate(['visit_id'=>'required|uuid','kind'=>'required|in:view,forward,back,exit,mention,link,sticker','target'=>'nullable|string|max:100']);
  abort_unless(app(StoryAccess::class)->canView((int)$r->user()->id,$story),403);
  if((int)$r->user()->id===(int)$story->user_id)return response()->json(['status'=>'owner_excluded']);
  $target=(string)($data['target']??'');
  if(in_array($data['kind'],['mention','link','sticker'],true)){
   $item=collect($story->interactions['items']??[])->firstWhere('id',$target);abort_unless($item,422);
   if($data['kind']!=='sticker')abort_unless(($item['content']['kind']??null)===$data['kind']||$data['kind']==='mention'&&($item['kind']??null)==='text',422);
  }else abort_if($target!=='',422);
  $base=['story_id'=>$story->id,'user_id'=>$r->user()->id,'visit_id'=>$data['visit_id']];
  if($data['kind']!=='view')abort_unless(DB::table('story_analytics_events')->where($base)->where('kind','view')->exists(),409,'Önce gerçek görüntülemeyi kaydet.');
  DB::table('story_analytics_events')->insertOrIgnore([...$base,'kind'=>$data['kind'],'target'=>$target,'created_at'=>now()]);
  if($data['kind']==='view')StoryView::firstOrCreate(['story_id'=>$story->id,'user_id'=>$r->user()->id],['viewed_at'=>now()]);
  return response()->json(['status'=>'ok']);
 }
 private function owner(Request $r,Story $story):void {abort_unless((int)$story->user_id===(int)$r->user()->id,403);}
 public function summary(Request $r,Story $story){
  $this->owner($r,$story);
  $q=DB::table('story_analytics_events')->where('story_id',$story->id);$counts=(clone$q)->selectRaw('kind,COUNT(*) AS total')->groupBy('kind')->pluck('total','kind');
  $legacyOnly=StoryView::where('story_id',$story->id)->where('user_id','!=',$story->user_id)
   ->whereNotIn('user_id',(clone$q)->where('kind','view')->select('user_id'))->distinct()->count('user_id');
  $likes=StoryLike::where('story_id',$story->id)->where('user_id','!=',$story->user_id)->count();
  $replies=Schema::hasColumn('direct_messages','story_id')?DirectMessage::where('story_id',$story->id)->whereNull('deleted_at')->where('user_id','!=',$story->user_id)->count():0;
  $widgets=Schema::hasTable('story_widget_responses')?StoryWidgetResponse::where('story_id',$story->id)->count():0;
  $engaged=(clone$q)->whereIn('kind',['mention','link','sticker'])->pluck('user_id')->merge(StoryLike::where('story_id',$story->id)->pluck('user_id'));
  if(Schema::hasColumn('direct_messages','story_id'))$engaged=$engaged->merge(DirectMessage::where('story_id',$story->id)->whereNull('deleted_at')->pluck('user_id'));
  if(Schema::hasTable('story_widget_responses'))$engaged=$engaged->merge(StoryWidgetResponse::where('story_id',$story->id)->pluck('user_id'));
  $reach=StoryView::where('story_id',$story->id)->where('user_id','!=',$story->user_id)->pluck('user_id')->merge((clone$q)->where('kind','view')->pluck('user_id'))->unique()->count();$engaged=$engaged->reject(fn($id)=>(int)$id===(int)$story->user_id)->unique()->count();
  return response()->json(['story_id'=>$story->id,'views'=>(int)($counts['view']??0)+$legacyOnly,'unique_viewers'=>$reach,'legacy_unique_viewers'=>$legacyOnly,'likes'=>$likes,'dm_replies'=>$replies,'widget_responses'=>$widgets,'mention_taps'=>(int)($counts['mention']??0),'link_taps'=>(int)($counts['link']??0),'sticker_taps'=>(int)($counts['sticker']??0),'forward'=>(int)($counts['forward']??0),'back'=>(int)($counts['back']??0),'exits'=>(int)($counts['exit']??0),'engaged_viewers'=>$engaged,'engagement_rate'=>$reach?round($engaged/$reach,4):null,'reach_rate'=>null,'reach_rate_reason'=>'Historical eligible audience size is not recorded.','collection_started'=>'phase18','active'=>$story->expires_at->isFuture()]);
 }
 public function viewers(Request $r,Story $story){
  $this->owner($r,$story);$data=$r->validate(['q'=>'nullable|string|max:80','cursor'=>'nullable|integer|min:0']);
  $blocked=UserBlock::where('blocker_id',$r->user()->id)->pluck('blocked_user_id')->merge(UserBlock::where('blocked_user_id',$r->user()->id)->pluck('blocker_id'));
  $rows=StoryView::where('story_id',$story->id)->where('user_id','!=',$story->user_id)->whereNotIn('user_id',$blocked)->where('id','>',(int)($data['cursor']??0))->whereHas('user',function($q)use($data){if($data['q']??'')$q->where(fn($u)=>$u->where('name','like','%'.$data['q'].'%')->orWhere('username','like','%'.$data['q'].'%'));})->with('user:id,name,username,avatar_url,profile_image')->orderBy('id')->limit(51)->get();
  $likes=StoryLike::where('story_id',$story->id)->whereIn('user_id',$rows->pluck('user_id'))->pluck('user_id')->all();
  return response()->json(['story_id'=>$story->id,'next_cursor'=>$rows->count()>50?$rows[49]->id:null,'data'=>$rows->take(50)->map(fn($v)=>['id'=>$v->id,'user'=>$v->user,'liked'=>in_array($v->user_id,$likes)])->values()]);
 }
 public function archive(Request $r){
  $cursor=max(0,(int)$r->input('cursor'));$rows=Story::where('user_id',$r->user()->id)->where('expires_at','<=',now())->when($cursor,fn($q)=>$q->where('id','<',$cursor))->orderByDesc('id')->limit(31)->get(['id','created_at','expires_at','media_type']);
  return response()->json(['items'=>$rows->take(30),'next_cursor'=>$rows->count()>30?$rows[29]->id:null]);
 }
}
