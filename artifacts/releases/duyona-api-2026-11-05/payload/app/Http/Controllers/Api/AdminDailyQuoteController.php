<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DailyQuote;
use Illuminate\Http\Request;

class AdminDailyQuoteController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    public function index(Request $request)
    {
        $this->ensureAdmin($request);
        $items = DailyQuote::query()
            ->with('user:id,name,username,profile_image,avatar_url')
            ->latest()
            ->get();

        return response()->json($items);
    }

    public function publish(Request $request, DailyQuote $dailyQuote)
    {
        $this->ensureAdmin($request);
        $dailyQuote->update([
            'status' => 'published',
            'published_at' => now(),
        ]);

        return response()->json($dailyQuote->fresh(['user:id,name,username,profile_image,avatar_url']));
    }

    public function unpublish(Request $request, DailyQuote $dailyQuote)
    {
        $this->ensureAdmin($request);
        $dailyQuote->update([
            'status' => 'pending',
            'published_at' => null,
        ]);

        return response()->json($dailyQuote->fresh(['user:id,name,username,profile_image,avatar_url']));
    }

    public function destroy(Request $request, DailyQuote $dailyQuote)
    {
        $this->ensureAdmin($request);
        $dailyQuote->delete();

        return response()->json(['status' => 'ok']);
    }
}
