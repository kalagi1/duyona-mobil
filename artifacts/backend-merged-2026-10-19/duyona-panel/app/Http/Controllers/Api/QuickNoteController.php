<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\QuickNote;
use Illuminate\Http\Request;

class QuickNoteController extends Controller
{
    public function index(Request $request)
    {
        $notes = QuickNote::query()
            ->where('user_id', $request->user()->id)
            ->latest()
            ->get();

        return response()->json($notes);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'note' => 'required|string|max:2000',
        ]);

        $note = QuickNote::create([
            'user_id' => $request->user()->id,
            'note' => $data['note'],
        ]);

        return response()->json($note, 201);
    }

    public function destroy(Request $request, QuickNote $quickNote)
    {
        if ((int) $quickNote->user_id !== (int) $request->user()->id) {
            return response()->json(['message' => 'Not bulunamadı.'], 404);
        }

        $quickNote->delete();

        return response()->json(['message' => 'Not silindi.']);
    }
}
