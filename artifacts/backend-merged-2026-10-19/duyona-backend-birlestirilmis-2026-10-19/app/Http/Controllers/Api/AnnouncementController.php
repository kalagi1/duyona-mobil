<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use App\Models\User;
use App\Models\UserNotification;
use Illuminate\Http\Request;

class AnnouncementController extends Controller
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

        $announcements = Announcement::orderByDesc('created_at')->get()->map(fn ($a) => [
            'id' => $a->id,
            'baslik' => $a->title,
            'icerik' => $a->content,
            'hedef' => match ($a->target) {
                'psychologists' => 'Psikologlar',
                'room_managers' => 'Masa Yöneticileri',
                'users' => 'Kullanıcılar',
                default => 'Tümü',
            },
            'onem' => $a->priority === 'important' ? 'onemli' : 'normal',
            'tarih' => $a->created_at->format('Y-m-d'),
            'okunma' => $a->views_count,
        ]);

        return response()->json($announcements);
    }

    public function store(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'baslik' => 'required|string|max:255',
            'icerik' => 'required|string|max:5000',
            'hedef' => 'required|in:Tümü,Psikologlar,Masa Yöneticileri,Kullanıcılar',
            'onem' => 'required|in:normal,onemli',
        ]);

        $target = match ($data['hedef']) {
            'Psikologlar' => 'psychologists',
            'Masa Yöneticileri' => 'room_managers',
            'Kullanıcılar' => 'users',
            default => 'all',
        };

        $announcement = Announcement::create([
            'title' => $data['baslik'],
            'content' => $data['icerik'],
            'target' => $target,
            'priority' => $data['onem'] === 'onemli' ? 'important' : 'normal',
            'created_by' => $request->user()->id,
        ]);

        // Hedef kullanıcılara bildirim gönder
        $query = User::where('is_banned', false);

        if ($target === 'psychologists') {
            $query->where('role', 'psychologist');
        } elseif ($target === 'room_managers') {
            $query->where('role', 'user')->where('is_room_manager_candidate', true);
        } elseif ($target === 'users') {
            $query->where('role', 'user');
        }

        $userIds = $query->pluck('id');

        $notifications = $userIds->map(fn ($userId) => [
            'user_id' => $userId,
            'title' => $data['baslik'],
            'body' => $data['icerik'],
            'data' => json_encode(['type' => 'announcement', 'announcement_id' => $announcement->id]),
            'is_read' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ])->toArray();

        // Toplu insert (chunk halinde)
        foreach (array_chunk($notifications, 500) as $chunk) {
            UserNotification::insert($chunk);
        }

        return response()->json([
            'id' => $announcement->id,
            'baslik' => $announcement->title,
            'icerik' => $announcement->content,
            'hedef' => $data['hedef'],
            'onem' => $data['onem'],
            'tarih' => $announcement->created_at->format('Y-m-d'),
            'okunma' => 0,
            'bildirim_sayisi' => $userIds->count(),
        ], 201);
    }

    public function update(Request $request, Announcement $announcement)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'baslik' => 'required|string|max:255',
            'icerik' => 'required|string|max:5000',
            'hedef' => 'required|in:Tümü,Psikologlar,Masa Yöneticileri,Kullanıcılar',
            'onem' => 'required|in:normal,onemli',
        ]);

        $announcement->update([
            'title' => $data['baslik'],
            'content' => $data['icerik'],
            'target' => match ($data['hedef']) {
                'Psikologlar' => 'psychologists',
                'Masa Yöneticileri' => 'room_managers',
                'Kullanıcılar' => 'users',
                default => 'all',
            },
            'priority' => $data['onem'] === 'onemli' ? 'important' : 'normal',
        ]);

        return response()->json([
            'id' => $announcement->id,
            'baslik' => $announcement->title,
            'icerik' => $announcement->content,
            'hedef' => $data['hedef'],
            'onem' => $data['onem'],
            'tarih' => $announcement->created_at->format('Y-m-d'),
            'okunma' => $announcement->views_count,
        ]);
    }

    public function destroy(Request $request, Announcement $announcement)
    {
        $this->authorizeAdmin($request);
        $announcement->delete();
        return response()->json(['message' => 'Duyuru silindi.']);
    }

    /**
     * Psikolog ve masa yöneticisi paneli için — kendi hedef kitlesindeki duyuruları getir
     */
    public function myAnnouncements(Request $request)
    {
        $user = $request->user();
        $targets = ['all'];

        if ($user->role === 'psychologist') {
            $targets[] = 'psychologists';
        } elseif ($user->is_room_manager_candidate) {
            $targets[] = 'room_managers';
        } else {
            $targets[] = 'users';
        }

        $announcements = Announcement::whereIn('target', $targets)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'baslik' => $a->title,
                'icerik' => $a->content,
                'onem' => $a->priority === 'important' ? 'onemli' : 'normal',
                'tarih' => $a->created_at->format('Y-m-d'),
            ]);

        return response()->json($announcements);
    }
}
