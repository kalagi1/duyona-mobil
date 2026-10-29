<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\RoomCategory;
use App\Support\RoomTagCatalog;
use Illuminate\Http\Request;

class AdminRoomCategoryController extends Controller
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

        return response()->json(
            RoomCategory::query()
                ->withCount('tags')
                ->orderBy('title')
                ->get(['id', 'title'])
        );
    }

    public function store(Request $request)
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'title' => 'required|string|max:100|unique:room_categories,title',
        ], [
            'title.required' => 'Kategori adı zorunludur.',
            'title.unique' => 'Bu kategori zaten mevcut.',
        ]);
        $category = RoomCategory::create($data);
        return response()->json($category, 201);
    }

    public function update(Request $request, RoomCategory $category)
    {
        $this->ensureAdmin($request);
        $data = $request->validate([
            'title' => 'required|string|max:100|unique:room_categories,title,' . $category->id,
        ]);
        $category->update($data);
        return response()->json($category);
    }

    public function destroy(Request $request, RoomCategory $category)
    {
        $this->ensureAdmin($request);
        $category->delete();
        return response()->json(['status' => 'ok']);
    }
}
