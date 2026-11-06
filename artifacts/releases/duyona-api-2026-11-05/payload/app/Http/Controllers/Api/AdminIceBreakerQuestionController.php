<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\IceBreakerQuestion;
use Illuminate\Http\Request;

class AdminIceBreakerQuestionController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu işlem için yetkiniz yok.');
        }
    }

    public function index(Request $request)
    {
        $this->authorizeAdmin($request);

        $questions = IceBreakerQuestion::query()
            ->orderByDesc('id')
            ->get();

        return response()->json($questions);
    }

    public function store(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'text' => ['required', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $question = IceBreakerQuestion::create([
            'text' => $data['text'],
            'is_active' => $data['is_active'] ?? true,
        ]);

        return response()->json($question, 201);
    }

    public function update(Request $request, IceBreakerQuestion $question)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'text' => ['required', 'string', 'max:1000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $question->update([
            'text' => $data['text'],
            'is_active' => $data['is_active'] ?? $question->is_active,
        ]);

        return response()->json($question);
    }

    public function destroy(Request $request, IceBreakerQuestion $question)
    {
        $this->authorizeAdmin($request);

        $question->delete();

        return response()->json(['message' => 'Soru silindi.']);
    }
}
