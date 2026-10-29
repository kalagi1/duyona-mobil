<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use Illuminate\Http\Request;

class AdminSiteContentController extends Controller
{
    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }

    public function updates(Request $request)
    {
        $this->ensureAdmin($request);
        $items = SiteContent::query()->where('key', 'updates')->value('data') ?? [];

        return response()->json([
            'items' => is_array($items) ? array_values($items) : [],
        ]);
    }

    public function saveUpdates(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'items' => 'nullable|array',
            'items.*.title' => 'required|string|max:255',
            'items.*.text' => 'nullable|string',
            'items.*.badge' => 'nullable|string|max:50',
            'items.*.cta_label' => 'nullable|string|max:100',
            'items.*.created_at' => 'nullable|date',
        ]);

        $items = collect($data['items'] ?? [])->map(function ($item) {
            return [
                'title' => trim((string) ($item['title'] ?? '')),
                'text' => trim((string) ($item['text'] ?? '')),
                'badge' => trim((string) ($item['badge'] ?? '')),
                'cta_label' => trim((string) ($item['cta_label'] ?? '')),
                'created_at' => !empty($item['created_at']) ? $item['created_at'] : now()->toDateString(),
            ];
        })->filter(fn ($item) => $item['title'] !== '')->values()->all();

        SiteContent::query()->updateOrCreate(
            ['key' => 'updates'],
            ['data' => $items]
        );

        return response()->json([
            'message' => 'Son gelişmeler kaydedildi.',
            'items' => $items,
        ]);
    }

    private const ALLOWED_KEYS = [
        'etkinlikler',
        'stat_kartlari',
        'gurur_tablosu',
        'haftalik_aktivite',
        'yatirim_haberi',
        'rapor_basligi',
        'landing',
        'kalp_icerikleri',
        'gundemler',
        'agreements',
    ];

    public function show(Request $request, string $key)
    {
        $this->ensureAdmin($request);
        if (!in_array($key, self::ALLOWED_KEYS, true)) {
            return response()->json(['message' => 'Geçersiz anahtar.'], 422);
        }
        $data = SiteContent::query()->where('key', $key)->value('data');
        return response()->json([
            'key' => $key,
            'data' => $data,
        ]);
    }

    public function save(Request $request, string $key)
    {
        $this->ensureAdmin($request);
        if (!in_array($key, self::ALLOWED_KEYS, true)) {
            return response()->json(['message' => 'Geçersiz anahtar.'], 422);
        }

        $payload = $request->all();

        if (!array_key_exists('data', $payload)) {
            $jsonPayload = $request->json()->all();
            if (array_key_exists('data', $jsonPayload)) {
                $payload = $jsonPayload;
            } elseif (!empty($jsonPayload)) {
                $payload = ['data' => $jsonPayload];
            } elseif ($request->getContent() !== '') {
                $decoded = json_decode($request->getContent(), true);
                if (json_last_error() === JSON_ERROR_NONE) {
                    if (is_array($decoded) && array_key_exists('data', $decoded)) {
                        $payload = $decoded;
                    } else {
                        $payload = ['data' => $decoded];
                    }
                }
            }
        }

        if (!array_key_exists('data', $payload)) {
            return response()->json(['message' => 'The data field is required.', 'errors' => ['data' => ['The data field is required.']]], 422);
        }

        SiteContent::query()->updateOrCreate(
            ['key' => $key],
            ['data' => $payload['data']]
        );

        return response()->json([
            'message' => 'Kaydedildi.',
            'key' => $key,
            'data' => $payload['data'],
        ]);
    }
}
