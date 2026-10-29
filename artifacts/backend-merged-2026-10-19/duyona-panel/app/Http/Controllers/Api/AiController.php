<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\AppointmentMessage;
use App\Models\ClientNote;
use App\Models\ClientTask;
use App\Models\User;
use App\Services\ClaudeInsightService;
use Illuminate\Http\Request;

class AiController extends Controller
{
    public function __construct(
        private readonly ClaudeInsightService $service
    ) {
    }

    public function summarizeAppointment(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if ($appointment->user_id !== $user->id && $appointment->client_user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        $psychologistId = $appointment->user_id;
        $clientId = $appointment->client_user_id;

        // Bu danışan-psikolog çifti için son 20 seans notu
        $notes = ClientNote::where('psychologist_id', $psychologistId)
            ->where('client_user_id', $clientId)
            ->orderByDesc('created_at')
            ->limit(20)
            ->get(['title', 'note', 'created_at'])
            ->map(fn ($n) => [
                'date' => $n->created_at?->toDateString(),
                'title' => $n->title,
                'note' => $n->note,
            ])
            ->toArray();

        if (count($notes) === 0) {
            return response()->json([
                'message' => 'Bu danışan için henüz not girilmemiş. Önce seans notu ekleyin.',
            ], 422);
        }

        // Randevu mesajları varsa onları da dahil et (opsiyonel)
        $messages = AppointmentMessage::where('appointment_id', $appointment->id)
            ->orderBy('created_at')
            ->get(['user_id', 'message', 'created_at'])
            ->map(fn ($m) => [
                'sender' => $m->user_id === $psychologistId ? 'psikolog' : 'danışan',
                'text' => $m->message,
            ])
            ->toArray();

        $client = $clientId ? User::find($clientId) : null;

        $payload = [
            'appointment' => [
                'date' => $appointment->date,
                'start_time' => $appointment->start_time,
                'duration_minutes' => $appointment->appointment_time,
            ],
            'client' => $client ? [
                'gender' => $client->gender,
            ] : null,
            'session_notes' => $notes,
            'session_messages' => $messages,
        ];

        try {
            $result = $this->service->summarizeSession($payload);
            return response()->json($result);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function homeworkForClient(Request $request, User $client)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Sadece psikologlar kullanabilir.'], 403);
        }

        $hasRelation = Appointment::where('user_id', $user->id)
            ->where('client_user_id', $client->id)
            ->exists();
        if (!$hasRelation) {
            return response()->json(['message' => 'Bu danışanla ilişkiniz yok.'], 403);
        }

        $notes = ClientNote::where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->latest()
            ->limit(10)
            ->get(['title', 'note', 'created_at'])
            ->toArray();

        $existingTasks = ClientTask::where('psychologist_id', $user->id)
            ->where('client_user_id', $client->id)
            ->latest()
            ->limit(10)
            ->get(['title', 'description'])
            ->toArray();

        $payload = [
            'client' => [
                'gender' => $client->gender,
                'birth_date' => $client->birth_date,
            ],
            'recent_notes' => $notes,
            'existing_tasks' => $existingTasks,
        ];

        try {
            $result = $this->service->suggestHomework($payload);
            return response()->json($result);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function riskCheck(Request $request)
    {
        $data = $request->validate([
            'text' => 'required|string|max:5000',
        ]);

        try {
            $result = $this->service->detectRisk($data['text']);
            return response()->json($result);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }
}
