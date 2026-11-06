<?php

namespace App\Services;

use App\Models\OpenAiSetting;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class ClaudeInsightService
{
    private const API_URL = 'https://api.anthropic.com/v1/messages';
    private const API_VERSION = '2023-06-01';
    public const DEFAULT_MODEL = 'claude-sonnet-5-5';

    /** Eski OpenAI model adı (gpt-...) kayıtlıysa Claude varsayılanına düş */
    private function modelFor(OpenAiSetting $settings): string
    {
        $model = trim((string) $settings->model);

        return str_starts_with(strtolower($model), 'claude') ? $model : self::DEFAULT_MODEL;
    }

    /** Anthropic hata yanıtını yöneticinin anlayacağı Türkçe mesaja çevirir */
    public static function friendlyApiError(int $status, ?string $apiMessage): string
    {
        $apiMessage = (string) $apiMessage;

        if (stripos($apiMessage, 'credit balance') !== false) {
            return 'Anthropic bakiyesi yetersiz. Console > Billing bölümünden kredi yükleyin.';
        }

        return match (true) {
            $status === 401 => 'API anahtarı geçersiz.',
            $status === 403 => 'Bu API anahtarının yetkisi yok.',
            $status === 404 => 'Model bulunamadı: ' . $apiMessage,
            $status === 429 => 'İstek limiti aşıldı, biraz sonra tekrar deneyin.',
            $status >= 500 => 'Anthropic şu an yanıt veremiyor (' . $status . '). Biraz sonra tekrar deneyin.',
            default => $apiMessage !== '' ? $apiMessage : 'Claude isteği başarısız (' . $status . ').',
        };
    }

    public function analyzeClient(array $payload): array
    {
        $settings = OpenAiSetting::query()->first();

        if (!$settings?->enabled || !$settings->api_key) {
            throw new \RuntimeException('Claude (yapay zeka) ayarları aktif değil.');
        }

        $systemPrompt = trim((string) ($settings->system_prompt ?: ''));
        if ($systemPrompt === '') {
            $systemPrompt = "Sen deneyimli bir klinik psikolog yardımcısısın. Verilen danışan bilgileri, seans notları ve ödev geçmişini değerlendir. Kısa ve profesyonel bir analiz üret. Cevabını JSON olarak ver ve şu alanları kullan: summary, current_state, risk_flags, recommended_focus, session_questions, homework_suggestions. risk_flags, recommended_focus, session_questions ve homework_suggestions alanları kısa string listeleri olmalı. Tanı koyma; sadece klinik gözlem ve çalışma önerisi sun.";
        }

        return $this->runJsonRequest($settings, $systemPrompt, $payload, [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'summary' => ['type' => 'string'],
                'current_state' => ['type' => 'string'],
                'risk_flags' => ['type' => 'array', 'items' => ['type' => 'string']],
                'recommended_focus' => ['type' => 'array', 'items' => ['type' => 'string']],
                'session_questions' => ['type' => 'array', 'items' => ['type' => 'string']],
                'homework_suggestions' => ['type' => 'array', 'items' => ['type' => 'string']],
            ],
            'required' => ['summary', 'current_state', 'risk_flags', 'recommended_focus', 'session_questions', 'homework_suggestions'],
        ], 'client_insight');
    }

    public function summarizeSession(array $payload): array
    {
        $settings = $this->requireEnabled('module_session_summary', 'Seans özeti modülü aktif değil.');

        $systemPrompt = "Sen klinik psikolog yardımcısısın. Verilen danışan seans notlarını (ve varsa mesajları) analiz et. Notlar psikoloğun kendi gözlemleri ve seans kayıtlarıdır. Bunlardan kapsamlı bir özet üret: danışanın sürecini, ele alınan temaları, duygusal durumu ve sonraki adımları çıkar. JSON formatı: summary (detaylı — notları sentezle), key_topics (en fazla 5 ana tema), emotional_tone (seanslardaki genel duygu atmosferi), client_mood (danışanın güncel ruh hali), next_steps (en fazla 3 klinik öneri). Tanı koyma, sadece klinik gözlem ve süreç özeti.";

        return $this->runJsonRequest($settings, $systemPrompt, $payload, [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'summary' => ['type' => 'string'],
                'key_topics' => ['type' => 'array', 'items' => ['type' => 'string']],
                'emotional_tone' => ['type' => 'string'],
                'client_mood' => ['type' => 'string'],
                'next_steps' => ['type' => 'array', 'items' => ['type' => 'string']],
            ],
            'required' => ['summary', 'key_topics', 'emotional_tone', 'client_mood', 'next_steps'],
        ], 'session_summary');
    }

    public function suggestHomework(array $payload): array
    {
        $settings = $this->requireEnabled('module_homework_suggestion', 'Ödev önerisi modülü aktif değil.');

        $systemPrompt = "Sen klinik psikolog yardımcısısın. Danışan durumuna göre 5 adet ödev/egzersiz öner. Her ödev için: title (kısa), description (1-2 cümle), category (nefes, günlük, yürüyüş, meditasyon, su, okuma, uyku, egzersiz, genel), duration_minutes (tahmini süre). JSON olarak dön.";

        return $this->runJsonRequest($settings, $systemPrompt, $payload, [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'suggestions' => [
                    'type' => 'array',
                    'items' => [
                        'type' => 'object',
                        'additionalProperties' => false,
                        'properties' => [
                            'title' => ['type' => 'string'],
                            'description' => ['type' => 'string'],
                            'category' => ['type' => 'string'],
                            'duration_minutes' => ['type' => 'integer'],
                        ],
                        'required' => ['title', 'description', 'category', 'duration_minutes'],
                    ],
                ],
            ],
            'required' => ['suggestions'],
        ], 'homework_suggestions');
    }

    public function detectRisk(string $text): array
    {
        $settings = $this->requireEnabled('module_risk_detection', 'Risk tespiti modülü aktif değil.');

        $systemPrompt = "Sen klinik risk değerlendirme yardımcısısın. Verilen metinde intihar, öz-zarar, şiddet, madde kullanımı, travma gibi risk içeren ifadeler var mı analiz et. JSON: risk_level (low, medium, high, critical), flags (string dizi — örn: self_harm, suicidal_ideation, violence, substance, crisis), rationale (kısa açıklama). Emin değilsen 'low' ver.";

        return $this->runJsonRequest($settings, $systemPrompt, ['text' => $text], [
            'type' => 'object',
            'additionalProperties' => false,
            'properties' => [
                'risk_level' => ['type' => 'string', 'enum' => ['low', 'medium', 'high', 'critical']],
                'flags' => ['type' => 'array', 'items' => ['type' => 'string']],
                'rationale' => ['type' => 'string'],
            ],
            'required' => ['risk_level', 'flags', 'rationale'],
        ], 'risk_check');
    }

    private function requireEnabled(string $moduleFlag, string $disabledMessage): OpenAiSetting
    {
        $settings = OpenAiSetting::query()->first();
        if (!$settings?->enabled || !$settings->api_key) {
            throw new \RuntimeException('Claude (yapay zeka) ayarları aktif değil.');
        }
        if (!$settings->{$moduleFlag}) {
            throw new \RuntimeException($disabledMessage);
        }
        return $settings;
    }

    private function runJsonRequest(OpenAiSetting $settings, string $systemPrompt, array $userPayload, array $schema, string $toolName): array
    {
        $response = Http::withHeaders([
                'x-api-key' => (string) $settings->api_key,
                'anthropic-version' => self::API_VERSION,
            ])
            ->acceptJson()
            ->timeout(60)
            ->post(self::API_URL, [
                'model' => $this->modelFor($settings),
                'max_tokens' => 2048,
                'system' => $systemPrompt,
                'messages' => [[
                    'role' => 'user',
                    'content' => json_encode($userPayload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
                ]],
                // Sonucu şemaya uygun yapılandırılmış JSON olarak almak için zorunlu araç çağrısı
                'tools' => [[
                    'name' => $toolName,
                    'description' => 'Analiz sonucunu verilen JSON şemasına uygun olarak döndür.',
                    'input_schema' => $schema,
                ]],
                'tool_choice' => ['type' => 'tool', 'name' => $toolName],
            ]);

        if (!$response->successful()) {
            $apiMessage = (string) $response->json('error.message');
            Log::warning('Claude isteği başarısız', ['status' => $response->status(), 'message' => $apiMessage]);

            // Anahtar/bakiye gibi yönetici konularını psikologa gösterme; ayrıntı log'da ve admin test ekranında
            $adminIssue = in_array($response->status(), [401, 403], true) || stripos($apiMessage, 'credit balance') !== false;
            throw new \RuntimeException($adminIssue
                ? 'Yapay zeka servisi şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.'
                : self::friendlyApiError($response->status(), $apiMessage));
        }

        $block = collect($response->json('content') ?? [])->firstWhere('type', 'tool_use');
        $decoded = $block['input'] ?? null;

        if (!is_array($decoded)) {
            throw new \RuntimeException('Claude yanıtı çözümlenemedi.');
        }

        return $decoded;
    }
}
