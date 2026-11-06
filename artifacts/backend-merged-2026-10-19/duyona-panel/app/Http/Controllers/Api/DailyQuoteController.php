<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DailyQuote;
use Illuminate\Http\Request;

class DailyQuoteController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        $items = DailyQuote::query()
            ->where('user_id', $user->id)
            ->latest()
            ->get(['id', 'quote', 'author', 'status', 'published_at', 'created_at']);

        return response()->json($items);
    }

    public function store(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'quote' => 'required|string|max:1000',
            'author' => 'nullable|string|max:255',
        ]);

        $item = DailyQuote::query()->create([
            'user_id' => $user->id,
            'quote' => trim($data['quote']),
            'author' => trim((string) ($data['author'] ?? $user->name)),
            // Admin onayı bekletmek yerine doğrudan yayınla: psikolog paylaşınca
            // "Günün Sözü" ekranında anında görünsün. Admin panelindeki
            // yayından kaldır/sil butonları moderasyon için hâlâ çalışıyor.
            'status' => 'published',
            'published_at' => now(),
        ]);

        return response()->json($item, 201);
    }

    public function published()
    {
        $items = DailyQuote::query()
            ->where('status', 'published')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->get(['id', 'quote', 'author', 'published_at', 'created_at']);

        return response()->json($items);
    }
}
