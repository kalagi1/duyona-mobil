<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use App\Models\NotificationDispatch;
use App\Models\UserFollow;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        // Sayfalama: ?limit=20 (1-50) ve ?before_id=<son gorulen id> ile eski bildirimler.
        $limit = max(1, min(50, (int) $request->input('limit', 50)));

        $query = UserNotification::where('user_id', $request->user()->id);
        if ($request->filled('before_id')) {
            $query->where('id', '<', (int) $request->input('before_id'));
        }

        $notifications=[];$cursor=null;
        // Scan past rows hidden by privacy without breaking cursor pagination.
        do {
            $rows=(clone $query)->when($cursor,fn($q)=>$q->where('id','<',$cursor))->orderByDesc('id')->limit(100)->get();
            foreach($rows as $notification){
                $cursor=$notification->id;
                if($this->isHiddenNotification($notification)||$this->isStaleFollowRequest($notification,(int)$request->user()->id))continue;
                $safe=app(\App\Services\StoryNotifications::class)->project($notification,(int)$request->user()->id);
                if($safe)$notifications[]=$safe;
                if(count($notifications)>=$limit)break;
            }
        }while(count($notifications)<$limit&&$rows->count()===100);
        return response()->json($notifications);
    }
    public function show(Request $request, UserNotification $notification){
        abort_unless((int)$notification->user_id===(int)$request->user()->id,404);
        $safe=app(\App\Services\StoryNotifications::class)->project($notification,(int)$request->user()->id);
        return response()->json($safe?:['id'=>$notification->id,'is_read'=>$notification->is_read,'title'=>'Bildirim','body'=>'Bu içerik artık görüntülenemiyor.','data'=>['type'=>'story_unavailable','recipient_id'=>(int)$request->user()->id]]);
    }
    public function unreadCount(Request $request){
        $count=0;
        UserNotification::where('user_id',$request->user()->id)->where('is_read',false)->orderBy('id')->chunkById(200,function($rows)use(&$count,$request){foreach($rows as$n)if(!$this->isHiddenNotification($n)&&!$this->isStaleFollowRequest($n,(int)$request->user()->id)&&app(\App\Services\StoryNotifications::class)->project($n,(int)$request->user()->id))$count++;});
        return response()->json(['unread_count'=>$count,'owner_id'=>(int)$request->user()->id]);
    }

    public function markRead(Request $request, UserNotification $notification)
    {
        if ((int) $notification->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $notification->update(['is_read' => true]);

        try{app(\App\Services\NotificationRealtime::class)->changed((int)$request->user()->id);}catch(\Throwable){}
        return response()->json(['id'=>$notification->id,'is_read'=>true]);
    }

    public function markAllRead(Request $request)
    {
        UserNotification::where('user_id', $request->user()->id)->update(['is_read' => true]);

        try{app(\App\Services\NotificationRealtime::class)->changed((int)$request->user()->id);}catch(\Throwable){}
        return response()->json(['status' => 'ok']);
    }

    public function trackOpen(Request $request)
    {
        $data = $request->validate(['campaign_id'=>'required|uuid']);
        NotificationDispatch::query()
            ->where('user_id',$request->user()->id)
            ->where('dedupe_key','campaign:'.$data['campaign_id'].':'.$request->user()->id)
            ->whereNull('opened_at')->update(['opened_at'=>now(),'status'=>'opened']);
        return response()->json(['status'=>'ok']);
    }

    private function isHiddenNotification(UserNotification $notification): bool
    {
        $type = strtolower((string) data_get($notification->data, 'type', ''));
        if ($type === 'post_repost' || in_array($type, \App\Services\StoryNotifications::TYPES, true)) {
            return false;
        }
        $text = strtolower(trim(
            (string) $notification->title . ' ' . (string) $notification->body
        ));

        return in_array($type, [
            'room_join_request_approved',
            'appointment_created',
            'appointment_cancelled',
            'appointment_reminder',
            'appointment_paid',
            'appointment_completed',
            'session_reminder',
            'session_started',
            'session_joined',
            'mood_daily_reminder',
            'task_assigned',
            'task_daily_reminder',
            'task_weekly_reminder',
            'education_approved',
            'new_offer',
        ], true)
            || str_contains($type, 'appointment')
            || str_contains($type, 'session')
            || str_contains($type, 'therapy')
            || str_contains($type, 'task')
            || str_contains($text, 'terapi')
            || str_contains($text, 'seans')
            || str_contains($text, 'randevu')
            || str_contains($text, 'psikolog');
    }

    private function isStaleFollowRequest(UserNotification $notification, int $userId): bool
    {
        if (data_get($notification->data, 'type') !== 'follow_request') {
            return false;
        }

        $followId = data_get($notification->data, 'follow_id')
            ?? data_get($notification->data, 'follow_request_id')
            ?? data_get($notification->data, 'request_id');

        if (!$followId) {
            return true;
        }

        return !UserFollow::query()
            ->whereKey($followId)
            ->where('followed_id', $userId)
            ->where('status', 'pending')
            ->exists();
    }
}
