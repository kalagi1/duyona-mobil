<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RoomCategory;
use App\Models\RoomTag;
use App\Support\RoomTagCatalog;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminRoomTagController extends Controller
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
        RoomTagCatalog::ensureDefaults();

        $query = RoomTag::query()->with('category:id,title');

        if ($request->filled('category_id')) {
            $query->where('category_id', (int) $request->input('category_id'));
        }

        return response()->json(
            $query
                ->orderBy('category_id')
                ->orderBy('title')
                ->get()
                ->map(fn (RoomTag $tag) => [
                    'id' => $tag->id,
                    'title' => $tag->title,
                    'category_id' => $tag->category_id,
                    'category_title' => $tag->category?->title,
                ])
                ->values()
        );
    }

    public function store(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:100',
                Rule::unique('room_tags', 'title')->where(
                    fn ($query) => $query->where('category_id', (int) $request->input('category_id'))
                ),
            ],
            'category_id' => 'required|integer|exists:room_categories,id',
        ], [
            'title.required' => 'Etiket adı zorunludur.',
            'title.unique' => 'Bu etiket zaten mevcut.',
            'category_id.required' => 'Kategori seçimi zorunludur.',
        ]);

        $tag = RoomTag::query()->create($data);
        $tag->load('category:id,title');

        return response()->json([
            'id' => $tag->id,
            'title' => $tag->title,
            'category_id' => $tag->category_id,
            'category_title' => $tag->category?->title,
        ], 201);
    }

    public function update(Request $request, RoomTag $tag)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'title' => [
                'required',
                'string',
                'max:100',
                Rule::unique('room_tags', 'title')
                    ->ignore($tag->id)
                    ->where(fn ($query) => $query->where('category_id', (int) $request->input('category_id', $tag->category_id))),
            ],
            'category_id' => 'required|integer|exists:room_categories,id',
        ]);

        $tag->update($data);
        $tag->load('category:id,title');

        return response()->json([
            'id' => $tag->id,
            'title' => $tag->title,
            'category_id' => $tag->category_id,
            'category_title' => $tag->category?->title,
        ]);
    }

    public function destroy(Request $request, RoomTag $tag)
    {
        $this->ensureAdmin($request);
        $tag->delete();

        return response()->json(['status' => 'ok']);
    }
}
