<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\ComplaintOffer;
use App\Models\User;
use App\Services\AgreementService;
use Illuminate\Http\Request;

class AgreementController extends Controller
{
    public function __construct(
        private readonly AgreementService $agreementService,
    ) {
    }

    public function psychologistPreview(Request $request)
    {
        $data = $request->validate([
            'name' => 'nullable|string|max:255',
            'email' => 'nullable|string|max:255',
            'phone' => 'nullable|string|max:30',
            'tax_number' => 'nullable|string|max:32',
            'address' => 'nullable|string|max:500',
            'iban' => 'nullable|string|max:80',
        ]);

        return response()->json(
            $this->agreementService->renderPsychologistAgreement($data)
        );
    }

    public function distanceSalesPreview(Request $request)
    {
        $data = $request->validate([
            'psychologist_id' => 'required|integer|exists:users,id',
            'date' => 'required|date',
            'hour' => 'required|integer|min:0|max:23',
            'service_area' => 'nullable|string|max:255',
            'complaint_id' => 'nullable|integer|exists:complaints,id',
            'offer_id' => 'nullable|integer|exists:complaint_offers,id',
        ]);

        $psychologist = User::query()->findOrFail($data['psychologist_id']);
        $amount = $this->resolvePreviewAmount($request->user()->id, $psychologist->id, $data);

        return response()->json(
            $this->agreementService->renderDistanceSalesAgreement($request->user(), $psychologist, [
                ...$data,
                'amount' => $amount,
            ])
        );
    }

    private function resolvePreviewAmount(int $clientUserId, int $psychologistId, array $data): float
    {
        $offerId = isset($data['offer_id']) ? (int) $data['offer_id'] : null;
        if (!$offerId) {
            return (float) ($data['amount'] ?? $this->defaultPsychologistFee($psychologistId));
        }

        $offer = ComplaintOffer::query()
            ->with('complaint:id,user_id')
            ->findOrFail($offerId);

        if ((int) $offer->psychologist_id !== $psychologistId) {
            abort(response()->json(['message' => 'Teklif seçilen psikoloğa ait değil.'], 422));
        }

        if (!empty($data['complaint_id']) && (int) $offer->complaint_id !== (int) $data['complaint_id']) {
            abort(response()->json(['message' => 'Teklif seçilen talebe ait değil.'], 422));
        }

        $complaint = $offer->complaint ?: Complaint::query()->find($offer->complaint_id);
        if (!$complaint || (int) $complaint->user_id !== $clientUserId) {
            abort(response()->json(['message' => 'Bu teklif için görüntüleme yetkiniz yok.'], 403));
        }

        return round((float) ($offer->price ?? 0), 2);
    }

    private function defaultPsychologistFee(int $psychologistId): float
    {
        $psychologist = User::query()->findOrFail($psychologistId);
        foreach (['session_price', 'appointment_fee', 'session_fee', 'price'] as $column) {
            if (array_key_exists($column, $psychologist->getAttributes())) {
                return round(User::effectiveSessionPrice($psychologist->{$column}), 2);
            }
        }

        return (float) User::DEFAULT_SESSION_PRICE;
    }
}
