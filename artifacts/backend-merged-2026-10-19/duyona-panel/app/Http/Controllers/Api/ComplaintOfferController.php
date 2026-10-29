<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\ComplaintOffer;
use App\Models\Appointment;
use App\Models\CalendarSlot;
use App\Models\UserNotification;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class ComplaintOfferController extends Controller
{
    private function isWorkingDay(\App\Models\User $psychologist, string $date): bool
    {
        $availableWeekdays = collect($psychologist->available_weekdays ?? [1, 2, 3, 4, 5, 6, 7])
            ->map(fn ($day) => (int) $day)
            ->all();

        return in_array(Carbon::parse($date)->dayOfWeekIso, $availableWeekdays, true);
    }

    public function store(Request $request, Complaint $complaint)
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($complaint->status === 'accepted') {
            return response()->json(['message' => 'Bu şikayet için teklif kabul edildi.'], 422);
        }

        $data = $request->validate([
            'price' => 'required|numeric|min:0',
            'message' => 'nullable|string|max:2000',
        ]);

        $offer = ComplaintOffer::create([
            'complaint_id' => $complaint->id,
            'psychologist_id' => $user->id,
            'price' => $data['price'],
            'message' => $data['message'] ?? null,
            'status' => 'pending',
        ]);

        $complaint->update(['status' => 'offered']);

        UserNotification::create([
            'user_id' => $complaint->user_id,
            'title' => 'Yeni teklif geldi',
            'body' => $complaint->title,
            'data' => [
                'type' => 'complaint_offer',
                'complaint_id' => $complaint->id,
                'offer_id' => $offer->id,
            ],
            'is_read' => false,
        ]);

        return response()->json($offer, 201);
    }

    public function accept(Request $request, ComplaintOffer $offer)
    {
        $user = $request->user();
        $complaint = $offer->complaint;
        if (!$complaint) {
            return response()->json(['message' => 'Şikayet bulunamadı.'], 404);
        }
        if ($complaint->user_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($complaint->status === 'accepted') {
            return response()->json(['message' => 'Bu şikayet için zaten teklif kabul edildi.'], 422);
        }

        $data = $request->validate([
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
        ]);

        $psychologist = $offer->psychologist;
        if (!$psychologist) {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }

        if (!in_array((int) $data['hour'], $psychologist->workingHoursForDate($data['date']), true)) {
            return response()->json(['message' => 'Seçilen saat çalışma saatleri dışında.'], 422);
        }
        if (!$this->isWorkingDay($psychologist, $data['date'])) {
            return response()->json(['message' => 'Seçilen gün çalışma günleri arasında değil.'], 422);
        }

        $requestedDateTime = Carbon::parse($data['date'] . ' ' . sprintf('%02d:00:00', $data['hour']));
        if ($requestedDateTime->lt(Carbon::now())) {
            return response()->json(['message' => 'Geçmiş bir saate randevu alınamaz.'], 422);
        }

        $existingSlot = CalendarSlot::where('user_id', $psychologist->id)
            ->where('date', $data['date'])
            ->where('hour', $data['hour'])
            ->first();

        if ($existingSlot && $existingSlot->status !== 'available') {
            return response()->json(['message' => 'Bu saat dolu.'], 422);
        }

        $existingAppointment = Appointment::where('user_id', $psychologist->id)
            ->where('date', $data['date'])
            ->where('start_time', sprintf('%02d:00', $data['hour']))
            ->first();

        if ($existingAppointment) {
            return response()->json(['message' => 'Bu saat dolu.'], 422);
        }

        CalendarSlot::updateOrCreate(
            [
                'user_id' => $psychologist->id,
                'date' => $data['date'],
                'hour' => $data['hour'],
            ],
            [
                'status' => 'busy',
                'client_name' => $user->name,
                'note' => $complaint->title,
            ]
        );

        $appointment = Appointment::create([
            'user_id' => $psychologist->id,
            'client_user_id' => $user->id,
            'appointment_type' => 2,
            'appointment_username' => $user->name,
            'date' => $data['date'],
            'start_time' => sprintf('%02d:00', $data['hour']),
            'appointment_time' => 50,
            'note' => 'Şikayet: ' . $complaint->title,
        ]);

        ComplaintOffer::where('complaint_id', $complaint->id)
            ->where('id', '!=', $offer->id)
            ->update(['status' => 'rejected']);

        $offer->update(['status' => 'accepted']);
        $complaint->update([
            'status' => 'accepted',
            'accepted_offer_id' => $offer->id,
        ]);

        UserNotification::create([
            'user_id' => $offer->psychologist_id,
            'title' => 'Teklifiniz kabul edildi',
            'body' => $complaint->title,
            'data' => [
                'type' => 'complaint_offer_accepted',
                'complaint_id' => $complaint->id,
                'offer_id' => $offer->id,
                'appointment_id' => $appointment->id,
            ],
            'is_read' => false,
        ]);

        UserNotification::create([
            'user_id' => $user->id,
            'title' => 'Randevu oluşturuldu',
            'body' => $psychologist->name . ' ile randevunuz oluşturuldu.',
            'data' => [
                'type' => 'appointment_created',
                'appointment_id' => $appointment->id,
                'psychologist_id' => $psychologist->id,
            ],
            'is_read' => false,
        ]);

        return response()->json(['status' => 'ok', 'appointment_id' => $appointment->id]);
    }

    public function update(Request $request, ComplaintOffer $offer)
    {
        $user = $request->user();
        if ($offer->psychologist_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($offer->status !== 'pending' || $offer->complaint->status === 'accepted') {
            return response()->json(['message' => 'Teklif güncellenemez.'], 422);
        }

        $data = $request->validate([
            'price' => 'required|numeric|min:0',
            'message' => 'nullable|string|max:2000',
        ]);

        $offer->update([
            'price' => $data['price'],
            'message' => $data['message'] ?? null,
        ]);

        return response()->json($offer);
    }

    public function destroy(Request $request, ComplaintOffer $offer)
    {
        $user = $request->user();
        if ($offer->psychologist_id !== $user->id) {
            return response()->json(['message' => 'Yetkiniz yok.'], 403);
        }

        if ($offer->status !== 'pending' || $offer->complaint->status === 'accepted') {
            return response()->json(['message' => 'Teklif geri çekilemez.'], 422);
        }

        $offer->delete();
        $offer->complaint->update(['status' => 'open']);

        return response()->json(['status' => 'ok']);
    }
}
