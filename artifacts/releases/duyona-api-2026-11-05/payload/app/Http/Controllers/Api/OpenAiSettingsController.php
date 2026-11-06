<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\OpenAiSetting;
use App\Services\ClaudeInsightService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

/**
 * Yapay zeka (Claude / Anthropic) ayarları.
 * Not: Tablo (open_ai_settings), model (OpenAiSetting) ve rota (/admin/openai) adları geriye uyumluluk için korunmuştur;
 * artık Anthropic Claude kullanılır.
 */
class OpenAiSettingsController extends Controller
{
    private function authorizeAdmin(Request $request): void
    {
        if ($request->user()->role !== 'admin') {
            abort(403, 'Bu işlem için yetkiniz yok.');
        }
    }

    /** API anahtarı arayüze asla açık gönderilmez: "sk-ant-api…abcd" */
    private function maskKey(?string $key): ?string
    {
        if (!$key) {
            return null;
        }

        return substr($key, 0, 10) . '…' . substr($key, -4);
    }

    private function isMasked(?string $value): bool
    {
        return $value !== null && str_contains($value, '…');
    }

    private function payload(?OpenAiSetting $settings): array
    {
        $model = trim((string) ($settings?->model ?? ''));

        return [
            'enabled' => (bool) ($settings?->enabled ?? false),
            'api_key' => $this->maskKey($settings?->api_key),
            'has_key' => (bool) ($settings?->api_key),
            // Eski OpenAI anahtarı kayıtlıysa uyarı verebilmek için
            'key_is_anthropic' => $settings?->api_key ? str_starts_with((string) $settings->api_key, 'sk-ant-') : null,
            'model' => str_starts_with(strtolower($model), 'claude') ? $model : ClaudeInsightService::DEFAULT_MODEL,
            'system_prompt' => $settings?->system_prompt ?: '',
            'module_client_insight' => (bool) ($settings?->module_client_insight ?? true),
            'module_session_summary' => (bool) ($settings?->module_session_summary ?? false),
            'module_homework_suggestion' => (bool) ($settings?->module_homework_suggestion ?? false),
            'module_risk_detection' => (bool) ($settings?->module_risk_detection ?? false),
        ];
    }

    public function show(Request $request)
    {
        $this->authorizeAdmin($request);

        return response()->json($this->payload(OpenAiSetting::query()->first()));
    }

    public function update(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'enabled' => 'required|boolean',
            'api_key' => 'nullable|string|max:5000',
            'model' => 'required|string|max:100',
            'system_prompt' => 'nullable|string|max:10000',
            'module_client_insight' => 'nullable|boolean',
            'module_session_summary' => 'nullable|boolean',
            'module_homework_suggestion' => 'nullable|boolean',
            'module_risk_detection' => 'nullable|boolean',
        ]);

        // Boş veya maskeli anahtar gelirse mevcut anahtarı koru
        if (empty($data['api_key']) || $this->isMasked($data['api_key'])) {
            unset($data['api_key']);
        }

        $settings = OpenAiSetting::query()->first();
        if ($settings) {
            $settings->update($data);
        } else {
            $settings = OpenAiSetting::query()->create($data);
        }

        return response()->json($this->payload($settings->fresh()));
    }

    /**
     * Bağlantı testi: küçük bir gerçek istek gönderir → anahtar, model VE bakiye birlikte doğrulanır.
     * (Anthropic, standart anahtarlar için bakiye sorgulama ucu sunmaz; bakiye yetersizse bu istek hata verir.)
     */
    public function test(Request $request)
    {
        $this->authorizeAdmin($request);

        $data = $request->validate([
            'api_key' => 'nullable|string|max:5000',
            'model' => 'nullable|string|max:100',
        ]);

        $stored = OpenAiSetting::query()->first();
        $apiKey = (!empty($data['api_key']) && !$this->isMasked($data['api_key'])) ? $data['api_key'] : $stored?->api_key;
        $model = trim((string) ($data['model'] ?? $stored?->model ?? ''));
        if (!str_starts_with(strtolower($model), 'claude')) {
            $model = ClaudeInsightService::DEFAULT_MODEL;
        }

        if (!$apiKey) {
            return response()->json(['success' => false, 'message' => 'API anahtarı boş.'], 422);
        }

        try {
            $response = Http::withHeaders([
                    'x-api-key' => $apiKey,
                    'anthropic-version' => '2023-06-01',
                ])
                ->timeout(20)
                ->acceptJson()
                ->post('https://api.anthropic.com/v1/messages', [
                    'model' => $model,
                    'max_tokens' => 8,
                    'messages' => [['role' => 'user', 'content' => 'ping']],
                ]);

            if (!$response->successful()) {
                return response()->json([
                    'success' => false,
                    'message' => ClaudeInsightService::friendlyApiError($response->status(), $response->json('error.message')),
                    'status' => $response->status(),
                ], 422);
            }

            return response()->json([
                'success' => true,
                'message' => 'Bağlantı başarılı: anahtar geçerli, model çalışıyor ve bakiye yeterli.',
                'model' => $model,
            ]);
        } catch (\Throwable $e) {
            return response()->json([
                'success' => false,
                'message' => 'Bağlantı hatası: ' . $e->getMessage(),
            ], 500);
        }
    }
}
