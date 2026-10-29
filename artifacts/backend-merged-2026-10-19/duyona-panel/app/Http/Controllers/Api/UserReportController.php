<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\UserReport;
use Illuminate\Http\Request;

class UserReportController extends Controller
{
    public function store(Request $request, User $user)
    {
        if ($request->user()->id === $user->id) {
            return response()->json(['message' => 'Kendi hesabınızı şikayet edemezsiniz.'], 422);
        }

        $data = $request->validate([
            'reason' => 'nullable|string|max:2000',
            'source' => 'nullable|string|max:100',
            'context_room_id' => 'nullable|string|max:120',
            'context_match_id' => 'nullable|string|max:120',
        ]);

        $source = trim((string) ($data['source'] ?? 'user_report'));
        $reason = trim((string) ($data['reason'] ?? ''));

        if ($reason === '') {
            $reason = $source === 'shadow_chat'
                ? 'Anonim sohbette uygunsuz davranış bildirimi'
                : 'Uygunsuz kullanıcı davranışı';
        }

        UserReport::create([
            'reporter_id' => $request->user()->id,
            'reported_user_id' => $user->id,
            'reason' => $reason,
            'source' => $source,
            'context_room_id' => $data['context_room_id'] ?? null,
            'context_match_id' => $data['context_match_id'] ?? null,
        ]);

        return response()->json(['status' => 'ok']);
    }
}
