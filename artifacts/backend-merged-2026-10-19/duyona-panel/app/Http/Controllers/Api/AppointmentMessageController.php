<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\AppointmentMessage;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class AppointmentMessageController extends Controller
{
    public function index(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if (!$this->canAccess($appointment, $user->id)) {
            return response()->json(['message' => 'Bu randevuya erişim yok.'], 403);
        }

        $messages = AppointmentMessage::query()
            ->with(['user:id,name,avatar_url,profile_image,role'])
            ->where('appointment_id', $appointment->id)
            ->orderBy('created_at', 'asc')
            ->get();

        return response()->json($messages);
    }

    public function store(Request $request, Appointment $appointment)
    {
        $user = $request->user();
        if (!$this->canAccess($appointment, $user->id)) {
            return response()->json(['message' => 'Bu randevuya erişim yok.'], 403);
        }

        // Multipart calismayan sunucularda istemci "attachment_base64" gonderir.
        if (!$request->hasFile('attachment')) {
            $b64 = \App\Support\Base64Media::toUploadedFile(
                $request->input('attachment_base64'),
                'appointment-attachment'
            );
            if ($b64) {
                $request->files->set('attachment', $b64);
            }
        }

        $validated = $request->validate([
            'message' => ['nullable', 'string', 'max:2000', 'required_without:attachment'],
            'attachment' => ['nullable', 'file', 'max:10240', 'required_without:message'],
        ]);

        $attachmentPath = null;
        $attachmentType = null;
        $attachmentName = null;
        $attachmentSize = null;

        if ($request->hasFile('attachment')) {
            $file = $request->file('attachment');
            $attachmentPath = $file->store('appointment-messages', 'public');
            $attachmentName = $file->getClientOriginalName();
            $attachmentSize = $file->getSize();
            $mime = (string) $file->getMimeType();
            $attachmentType = str_starts_with($mime, 'image/') ? 'image' : 'file';
        }

        $message = AppointmentMessage::create([
            'appointment_id' => $appointment->id,
            'user_id' => $user->id,
            'message' => trim((string) ($validated['message'] ?? '')),
            'attachment_path' => $attachmentPath,
            'attachment_type' => $attachmentType,
            'attachment_name' => $attachmentName,
            'attachment_size' => $attachmentSize,
        ]);

        $message->load(['user:id,name,avatar_url,profile_image,role']);

        $this->publishAblyMessage($appointment->id, $message);

        return response()->json($message, 201);
    }

    private function canAccess(Appointment $appointment, int $userId): bool
    {
        return (int) $appointment->user_id === $userId || (int) $appointment->client_user_id === $userId;
    }

    private function publishAblyMessage(int $appointmentId, AppointmentMessage $message): void
    {
        $key = env('ABLY_API_KEY');
        if (!$key) {
            return;
        }

        $parts = explode(':', $key, 2);
        if (count($parts) !== 2) {
            return;
        }

        [$keyName, $keySecret] = $parts;
        $channel = 'appointment:' . $appointmentId;
        $payload = [
            'id' => $message->id,
            'appointment_id' => $appointmentId,
            'user_id' => $message->user_id,
            'message' => $message->message,
            'created_at' => $message->created_at?->toISOString(),
            'attachment_type' => $message->attachment_type,
            'attachment_name' => $message->attachment_name,
            'attachment_size' => $message->attachment_size,
            'attachment_url' => $message->attachment_url,
            'user' => [
                'id' => $message->user?->id,
                'name' => $message->user?->name,
                'avatar_url' => $message->user?->avatar_url,
                'profile_image' => $message->user?->profile_image,
                'role' => $message->user?->role,
            ],
        ];

        Http::asJson()
            ->withBasicAuth($keyName, $keySecret)
            ->post("https://rest.ably.io/channels/{$channel}/messages", [
                'name' => 'message',
                'data' => $payload,
            ])
            ->throwIfServerError();
    }
}
