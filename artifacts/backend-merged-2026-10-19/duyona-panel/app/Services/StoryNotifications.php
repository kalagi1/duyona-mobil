<?php
namespace App\Services;
use App\Jobs\DeliverStoryNotification;
use App\Models\{Story,StoryLike,StoryComment,StoryWidgetResponse,User,UserBlock,UserNotification,NotificationDispatch,DirectMessage,DirectConversation,DirectConversationParticipant};
use Illuminate\Support\Facades\{DB,Schema,Log};
class StoryNotifications {
 public const TYPES=['story_mention','story_like','story_reply','story_interaction','story_comment'];
 public function available(): bool {return Schema::hasTable('notification_dispatches')&&Schema::hasColumn('notification_dispatches','payload');}
 public function mentions(Story $story): void {
  $ids=[];
  foreach(($story->interactions['items']??[])as$item){
   if(($item['kind']??null)==='text')foreach(($item['mentions']??[])as$m)$ids[]=(int)($m['userId']??0);
   elseif(($item['content']['kind']??null)==='mention')$ids[]=(int)($item['content']['userId']??0);
  }
  foreach(array_unique($ids)as$id)if($id>0)$this->enqueue($story,'mention',(int)$story->user_id,$id,'mention');
 }
 public function enqueue(Story $story,string $kind,int $actorId,int $recipientId,string $event,array $extra=[]): void {
  if(!$this->available()||$actorId===$recipientId||$recipientId<=0)return;
  $payload=['kind'=>$kind,'actor_id'=>$actorId,'story_id'=>(int)$story->id,...$extra];
  if(!$this->eligible($payload,$recipientId))return;
  $row=NotificationDispatch::firstOrCreate(['user_id'=>$recipientId,'dedupe_key'=>'story:'.$story->id.':'.$actorId.':'.$event],
   ['category'=>$kind==='reply'?'message':'social','status'=>'pending','source_type'=>'story','source_id'=>$story->id,'payload'=>$payload,'available_at'=>now()]);
  if($row->status==='suppressed'&&!$row->notification_id)$row->update(['status'=>'pending','available_at'=>now()]);
  if(!in_array($row->status,['pending','processing'],true))return;
  // Explicit DB queue even when QUEUE_CONNECTION=sync; provider I/O is never inline.
  DB::afterCommit(function()use($row){
   try{if(Schema::hasTable('jobs'))DeliverStoryNotification::dispatch($row->id)->onConnection('database')->onQueue('notifications');}
   catch(\Throwable $e){Log::warning('Story notification awaits outbox recovery',['dispatch_id'=>$row->id]);}
  });
 }
 private function blocked(int $a,int $b): bool {
  return UserBlock::where(fn($q)=>$q->where('blocker_id',$a)->where('blocked_user_id',$b))->orWhere(fn($q)=>$q->where('blocker_id',$b)->where('blocked_user_id',$a))->exists();
 }
 private function replyReadable(array $p,int $recipient): bool {
  $message=DirectMessage::find((int)($p['message_id']??0));
  if(!$message||$message->deleted_at||(int)$message->story_id!==(int)$p['story_id']||(int)$message->user_id!==(int)$p['actor_id'])return false;
  $conversation=DirectConversation::find($message->conversation_id);
  if(!$conversation||$conversation->is_group)return false;
  $participants=DirectConversationParticipant::where('conversation_id',$conversation->id)->get();
  $mine=$participants->firstWhere('user_id',$recipient);
  return $participants->count()===2&&$participants->contains('user_id',(int)$p['actor_id'])&&$mine&&!$mine->is_muted&&!$mine->hidden_at;
 }
 public function eligible(array $p,int $recipient,bool $allowExpiredReply=false): bool {
  $actor=(int)($p['actor_id']??0);$kind=$p['kind']??'';
  if(!$actor||$actor===$recipient||!User::find($actor)||!User::find($recipient)||$this->blocked($actor,$recipient))return false;
  if(!app(NotificationPolicyService::class)->allows($recipient,$kind==='reply'?'message':'social',null,true))return false;
  if($kind==='reply'&&!$this->replyReadable($p,$recipient))return false;
  $story=Story::find((int)($p['story_id']??0));
  if($allowExpiredReply&&$kind==='reply'&&(!$story||!$story->expires_at?->isFuture()))return true;
  if(!$story||!$story->created_at||$story->created_at->isFuture()||$story->created_at->copy()->addDay()->lte(now()))return false;
  $access=app(StoryAccess::class);
  if(!$access->canView($actor,$story)||!$access->canView($recipient,$story))return false;
  if($kind==='mention'){
   if((int)$story->user_id!==$actor)return false;
   foreach(($story->interactions['items']??[])as$item){
    if(($item['content']['kind']??null)==='mention'&&(int)($item['content']['userId']??0)===$recipient)return true;
    foreach(($item['mentions']??[])as$m)if((int)($m['userId']??0)===$recipient)return true;
   }return false;
  }
  if((int)$story->user_id!==$recipient)return false;
  return match($kind){
   'like'=>StoryLike::where('story_id',$story->id)->where('user_id',$actor)->exists(),
   'reply'=>true,
   'widget'=>StoryWidgetResponse::whereKey((int)($p['response_id']??0))->where('story_id',$story->id)->where('user_id',$actor)->exists(),
   'comment'=>StoryComment::whereKey((int)($p['comment_id']??0))->where('story_id',$story->id)->where('user_id',$actor)->exists(),
   default=>false,
  };
 }
 private function presentation(array $p,int $recipient): array {
  $actor=User::findOrFail((int)$p['actor_id']);$name=$actor->name?:$actor->username?:'Bir kullanıcı';
  $kind=$p['kind'];$type=match($kind){'mention'=>'story_mention','like'=>'story_like','reply'=>'story_reply',default=>'story_interaction'};
  $text=match($kind){'mention'=>'seni hikâyesinde etiketledi.','like'=>'hikâyeni beğendi.','reply'=>'hikâyene mesajla yanıt verdi.','widget'=>'hikâyendeki bir çıkartmayla etkileşime geçti.',default=>'hikâyene yorum yaptı.'};
  $data=['type'=>$type,'story_notification_version'=>1,'recipient_id'=>$recipient,'story_id'=>(int)$p['story_id'],'story_user_id'=>$kind==='mention'?(int)$p['actor_id']:$recipient,'actor_id'=>(int)$actor->id,'actor_name'=>$name,'actor_username'=>$actor->username,'actor_avatar_url'=>$actor->avatar_url,'actor_profile_image'=>$actor->profile_image,'event'=>$p];
  if($kind==='reply'){$m=DirectMessage::findOrFail($p['message_id']);$data['conversation_id']=(int)$m->conversation_id;$data['message_id']=(int)$m->id;}
  if(isset($p['sticker_id']))$data['sticker_id']=$p['sticker_id'];
  return ['title'=>$name,'body'=>$text,'data'=>$data];
 }
 public function deliver(int $id): void {
  // One worker claims a bounded lease. A crashed job can be recovered by the scheduler.
  $claim=NotificationDispatch::whereKey($id)->where('source_type','story')->whereNotNull('payload')->where(function($q){$q->where('status','pending')->orWhere(fn($p)=>$p->where('status','processing')->where('leased_until','<',now()));})->where(fn($q)=>$q->whereNull('available_at')->orWhere('available_at','<=',now()))
   ->update(['status'=>'processing','leased_until'=>now()->addMinutes(2),'attempts'=>DB::raw('attempts + 1')]);
  if(!$claim)return;
  try{
   $row=NotificationDispatch::findOrFail($id);$p=$row->payload;
   if(!$this->eligible($p,(int)$row->user_id)){$row->update(['status'=>'suppressed','leased_until'=>null]);return;}
   $values=$this->presentation($p,(int)$row->user_id);
   $notification=DB::transaction(function()use($row,$values){
    $locked=NotificationDispatch::whereKey($row->id)->lockForUpdate()->firstOrFail();
    if($locked->notification_id)return UserNotification::findOrFail($locked->notification_id);
    $notification=app(ExpoPushService::class)->createNotification((int)$row->user_id,$values['title'],$values['body'],$values['data'],false);
    $notification->update(['data'=>[...$notification->data,'notification_id'=>$notification->id]]);
    $locked->update(['notification_id'=>$notification->id]);return $notification;
   });
   if($p['kind']==='reply'){
    $m=DirectMessage::find($p['message_id']);
    if($m)app(NotificationRealtime::class)->publish('dm:conversation:'.$m->conversation_id,'message',['conversation_id'=>(int)$m->conversation_id,'refresh'=>true]);
   }
   app(NotificationRealtime::class)->changed((int)$row->user_id);
   // Expo has no idempotent send API: claim before sending prevents duplicate pushes
   // after a worker restart. The durable inbox remains the authoritative delivery.
   if($this->eligible($p,(int)$row->user_id)&&NotificationDispatch::whereKey($id)->whereNull('push_claimed_at')->update(['push_claimed_at'=>now()])){
    app(ExpoPushService::class)->sendPushToUser((int)$row->user_id,'Duyona','Yeni bir bildirimin var.',
     ['type'=>'story_notification','notification_id'=>$notification->id,'recipient_id'=>(int)$row->user_id],false,
     ['category'=>$row->category,'dedupe_key'=>'story-push:'.$id]);
   }
   $row->update(['status'=>'sent','delivered_at'=>now(),'leased_until'=>null]);
  }catch(\Throwable $e){NotificationDispatch::whereKey($id)->update(['status'=>'pending','available_at'=>now()->addSeconds(10),'leased_until'=>null]);throw $e;}
 }
 public function readConversation(int $conversation,int $user): void {
  if(!Schema::hasTable('user_notifications'))return;
  UserNotification::where('user_id',$user)->where('data->type','story_reply')->where('data->conversation_id',$conversation)->update(['is_read'=>true]);
  try{app(NotificationRealtime::class)->changed($user);}catch(\Throwable){}
 }
 public function project(UserNotification $n,int $userId): ?array {
  $data=$n->data??[];$type=$data['type']??'';
  if(!in_array($type,self::TYPES,true))return $n->toArray();
  $kind=match($type){'story_mention'=>'mention','story_like'=>'like','story_reply'=>'reply','story_comment'=>'comment',default=>'widget'};
  $p=$data['event']??['kind'=>$kind,'actor_id'=>(int)($data['actor_id']??0),'story_id'=>(int)($data['story_id']??0),'comment_id'=>(int)($data['comment_id']??0),'message_id'=>(int)($data['message_id']??0)];
  $actor=(int)($p['actor_id']??0);if(!$actor||$actor===$userId||$this->blocked($actor,$userId))return null;
  if(!app(NotificationPolicyService::class)->allows($userId,$kind==='reply'?'message':'social',null,true))return null;
  $story=Story::find((int)$p['story_id']);
  if(!$story||!$story->expires_at?->isFuture()||$story->created_at?->copy()->addDay()->lte(now())){
   if($kind==='reply'&&$this->eligible($p,$userId,true))return [...$n->toArray(),'data'=>array_diff_key($data,['event'=>1])];
   return [...$n->toArray(),'title'=>'Hikâye bildirimi','body'=>'Bu hikâye silinmiş veya süresi dolmuş olabilir.','data'=>['type'=>'story_unavailable','notification_id'=>$n->id,'recipient_id'=>$userId]];
  }
  if(!$this->eligible($p,$userId))return null;
  return [...$n->toArray(),'data'=>array_diff_key($data,['event'=>1])];
 }
}
