<?php

namespace App\Services;

use App\Models\OpenAiSetting;
use Illuminate\Support\Facades\Http;

class OpenAiInsightService
{
    private function supportsReasoning(string $model): bool
    {
        $normalized = strtolower(trim($model));

        return str_starts_with($normalized, 'o1')
            || str_starts_with($normalized, 'o3')
            || str_starts_with($normalized, 'o4')
            || str_starts_with($normalized, 'gpt-5');
    }

    public function analyzeClient(array $payload): array
    {
        $settings = OpenAiSetting::query()->first();

        if (!$settings?->enabled || !$settings->api_key) {
            throw new \RuntimeException('OpenAI ayarları aktif değil.');
        }

        $systemPrompt = trim((string) ($settings->system_prompt ?: ''));
        if ($systemPrompt === '') {
            $systemPrompt = "Sen deneyimli bir klinik psikolog yardımcısısın. Verilen danışan bilgileri, seans notları ve ödev geçmişini değerlendir. Kısa ve profesyonel bir analiz üret. Cevabını JSON olarak ver ve şu alanları kullan: summary, current_state, risk_flags, recommended_focus, session_questions, homework_suggestions. risk_flags, recommended_focus, session_questions ve homework_suggestions alanları kısa string listeleri olmalı. Tanı koyma; sadece klinik gözlem ve çalışma önerisi sun.";
        }

        $model = $settings->model ?: 'gpt-4.1';
        $requestPayload = [
            'model' => $model,
            'input' => [
                [
                    'role' => 'system',
                    'content' => [
                        [
                            'type' => 'input_text',
                            'text' => $systemPrompt,
                        ],
                    ],
                ],
                [
                    'role' => 'user',
                    'content' => [
                        [
                            'type' => 'input_text',
                            'text' => json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
                        ],
                    ],
                ],
            ],
            'text' => [
                'format' => [
                    'type' => 'json_schema',
                    'name' => 'client_insight',
                    'schema' => [
                        'type' => 'object',
                        'additionalProperties' => false,
                        'properties' => [
                            'summary' => ['type' => 'string'],
                            'current_state' => ['type' => 'string'],
                            'risk_flags' => [
                                'type' => 'array',
                                'items' => ['type' => 'string'],
                            ],
                            'recommended_focus' => [
                                'type' => 'array',
                                'items' => ['type' => 'string'],
                            ],
                            'session_questions' => [
                                'type' => 'array',
                                'items' => ['type' => 'string'],
                            ],
                            'homework_suggestions' => [
                                'type' => 'array',
                                'items' => ['type' => 'string'],
                            ],
                        ],
                        'required' => [
                            'summary',
                            'current_state',
                            'risk_flags',
                            'recommended_focus',
                            'session_questions',
                            'homework_suggestions',
                        ],
                    ],
                    'strict' => true,
                ],
            ],
            'max_output_tokens' => 1200,
        ];

        if ($this->supportsReasoning($model)) {
            $requestPayload['reasoning'] = [
                'effort' => 'medium',
            ];
        }

        $response = Http::withToken($settings->api_key)
            ->acceptJson()
            ->post('https://api.openai.com/v1/responses', $requestPayload)
            ->throw();

        $data = $response->json();
        $outputText = (string) data_get($data, 'output.0.content.0.text', '{}');
        $decoded = json_decode($outputText, true);

        if (!is_array($decoded)) {
            throw new \RuntimeException('OpenAI analizi çözümlenemedi.');
        }

        return $decoded;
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
            throw new \RuntimeException('OpenAI ayarları aktif değil.');
        }
        if (!$settings->{$moduleFlag}) {
            throw new \RuntimeException($disabledMessage);
        }
        return $settings;
    }

    private function runJsonRequest(OpenAiSetting $settings, string $systemPrompt, array $userPayload, array $schema, string $schemaName): array
    {
        $model = $settings->model ?: 'gpt-4.1';
        $requestPayload = [
            'model' => $model,
            'input' => [
                [
                    'role' => 'system',
                    'content' => [['type' => 'input_text', 'text' => $systemPrompt]],
                ],
                [
                    'role' => 'user',
                    'content' => [[
                        'type' => 'input_text',
                        'text' => json_encode($userPayload, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT),
                    ]],
                ],
            ],
            'text' => [
                'format' => [
                    'type' => 'json_schema',
                    'name' => $schemaName,
                    'schema' => $schema,
                    'strict' => true,
                ],
            ],
            'max_output_tokens' => 1200,
        ];

        if ($this->supportsReasoning($model)) {
            $requestPayload['reasoning'] = ['effort' => 'medium'];
        }

        $response = Http::withToken($settings->api_key)
            ->acceptJson()
            ->post('https://api.openai.com/v1/responses', $requestPayload)
            ->throw();

        $data = $response->json();
        $outputText = (string) data_get($data, 'output.0.content.0.text', '{}');
        $decoded = json_decode($outputText, true);

        if (!is_array($decoded)) {
            throw new \RuntimeException('OpenAI yanıtı çözümlenemedi.');
        }

        return $decoded;
    }
}
