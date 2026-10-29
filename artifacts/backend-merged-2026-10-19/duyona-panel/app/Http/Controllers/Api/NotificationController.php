<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\UserNotification;
use App\Models\UserFollow;
use App\Models\NotificationDispatch;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $notifications = UserNotification::where('user_id', $request->user()->id)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->reject(fn (UserNotification $notification) =>
                $this->isServiceNotification($notification) ||
                $this->isStaleFollowRequest($notification, (int) $request->user()->id)
            )
            ->values();

        return response()->json($notifications);
    }

    public function markRead(Request $request, UserNotification $notification)
    {
        if ((int) $notification->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $notification->update(['is_read' => true]);

        return response()->json($notification);
    }

    public function markAllRead(Request $request)
    {
        UserNotification::where('user_id', $request->user()->id)->update(['is_read' => true]);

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

    private function isServiceNotification(UserNotification $notification): bool
    {
        $type = strtolower((string) data_get($notification->data, 'type', ''));
        $text = strtolower(trim(
            (string) $notification->title . ' ' . (string) $notification->body
        ));

        return in_array($type, [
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
