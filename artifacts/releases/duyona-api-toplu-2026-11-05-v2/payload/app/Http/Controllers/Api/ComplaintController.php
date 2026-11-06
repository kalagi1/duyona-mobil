<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\ComplaintOffer;
use App\Models\UserNotification;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ComplaintController extends Controller
{
    private function publishAbly(string $channel, string $name, array $data): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) return;
        try {
            Http::timeout(5)->withBasicAuth(...explode(':', $key, 2))
                ->post("https://rest.ably.io/channels/{$channel}/messages", [
                    'name' => $name,
                    'data' => $data,
                ]);
        } catch (\Throwable $e) {
            Log::warning('Ably publish failed: ' . $e->getMessage());
        }
    }

    public function index(Request $request)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        // Open/offered complaints visible to all psychologists
        // + accepted complaints where THIS psychologist's offer was accepted
        $acceptedOfferIds = ComplaintOffer::where('psychologist_id', $user->id)
            ->where('status', 'accepted')
            ->pluck('id');

        $complaints = Complaint::with(['user:id,name,profile_image,avatar_url', 'offers' => function ($q) use ($user) {
                $q->where('psychologist_id', $user->id)->orderByDesc('created_at');
            }])
            ->where(function ($q) use ($acceptedOfferIds) {
                $q->whereIn('status', ['open', 'offered'])
                  ->orWhere(function ($q2) use ($acceptedOfferIds) {
                      $q2->where('status', 'accepted')
                         ->whereIn('accepted_offer_id', $acceptedOfferIds);
                  });
            })
            ->latest()
            ->get();

        return response()->json($complaints);
    }

    public function my(Request $request)
    {
        $user = $request->user();
        $complaints = Complaint::with(['offers.psychologist:id,name,profile_image,avatar_url'])
            ->where('user_id', $user->id)
            ->latest()
            ->get();

        return response()->json($complaints);
    }

    public function show(Request $request, Complaint $complaint)
    {
        $user = $request->user();
        if ($user->role === 'psychologist') {
            $complaint->load([
                'user:id,name,profile_image,avatar_url',
                'offers' => function ($q) use ($user) {
                    $q->where('psychologist_id', $user->id)->orderByDesc('created_at');
                },
            ]);
            return response()->json($complaint);
        }

        if ($complaint->user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $complaint->load(['offers.psychologist:id,name,profile_image,avatar_url']);
        return response()->json($complaint);
    }

    public function store(Request $request)
    {
        $user = $request->user();
        if ($user->role !== 'user') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'description' => 'required|string|max:5000',
            'budget' => 'nullable|numeric|min:0',
        ]);

        $complaint = Complaint::create([
            'user_id' => $user->id,
            'title' => $data['title'],
            'description' => $data['description'],
            'budget' => $data['budget'] ?? null,
            'status' => 'open',
        ]);

        // Ably: tüm psikologların abone olduğu kanala yeni teklif bildir
        $this->publishAbly('complaints:all', 'complaint.created', [
            'id' => $complaint->id,
            'title' => $complaint->title,
            'budget' => $complaint->budget,
            'created_at' => $complaint->created_at?->toIso8601String(),
        ]);

        return response()->json($complaint, 201);
    }

    public function destroy(Request $request, Complaint $complaint)
    {
        $user = $request->user();
        if ($user->role !== 'user' || (int) $complaint->user_id !== (int) $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if (in_array($complaint->status, ['accepted', 'closed'], true)) {
            return response()->json([
                'message' => 'Bu talep artık kaldırılamaz.',
            ], 422);
        }

        $complaint->delete();

        return response()->json([
            'message' => 'Talep kaldırıldı.',
        ]);
    }
}
