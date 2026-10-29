<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ClientNote;
use App\Models\User;
use Illuminate\Http\Request;

class ClientNoteController extends Controller
{
    /**
     * Psikologun tüm notlarını (tüm danışanlar) listele
     */
    public function all(Request $request)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $notes = ClientNote::where('psychologist_id', $user->id)
            ->with('client:id,name')
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (ClientNote $n) => [
                'id' => (string) $n->id,
                'danisanId' => (string) $n->client_user_id,
                'danisanAd' => $n->client->name ?? 'Danışan',
                'seansNo' => $n->session_number ?? 0,
                'tarih' => $n->created_at->format('d M Y'),
                'baslik' => $n->title ?? 'Seans Notu',
                'icerik' => $n->note,
            ]);

        return response()->json($notes);
    }

    public function index(Request $request, User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $notes = ClientNote::where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->orderByDesc('created_at')
            ->get()
            ->map(fn (ClientNote $n) => [
                'id' => (string) $n->id,
                'danisanId' => (string) $n->client_user_id,
                'seansNo' => $n->session_number ?? 0,
                'tarih' => $n->created_at->format('d M Y'),
                'baslik' => $n->title ?? 'Seans Notu',
                'icerik' => $n->note,
            ]);

        return response()->json($notes);
    }

    public function store(Request $request, User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'title' => 'nullable|string|max:200',
            'session_number' => 'nullable|integer|min:1',
            'note' => 'required|string|max:4000',
        ]);

        $note = ClientNote::create([
            'psychologist_id' => $user->id,
            'client_user_id' => $client->id,
            'title' => $data['title'] ?? null,
            'session_number' => $data['session_number'] ?? null,
            'note' => $data['note'],
        ]);

        return response()->json($note->fresh(), 201);
    }

    public function update(Request $request, User $client, ClientNote $note)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ((int) $note->psychologist_id !== (int) $user->id || (int) $note->client_user_id !== (int) $client->id) {
            return response()->json(['message' => 'Not bulunamadı.'], 404);
        }

        $data = $request->validate([
            'title' => 'nullable|string|max:200',
            'session_number' => 'nullable|integer|min:1',
            'note' => 'required|string|max:4000',
        ]);

        $note->update([
            'title' => $data['title'] ?? $note->title,
            'session_number' => $data['session_number'] ?? $note->session_number,
            'note' => $data['note'],
        ]);

        return response()->json($note->fresh());
    }

    public function destroy(Request $request, User $client, ClientNote $note)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ((int) $note->psychologist_id !== (int) $user->id || (int) $note->client_user_id !== (int) $client->id) {
            return response()->json(['message' => 'Not bulunamadı.'], 404);
        }

        $note->delete();

        return response()->json(['message' => 'Not silindi.']);
    }
}
