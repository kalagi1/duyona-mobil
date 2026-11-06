<?php

namespace App\Services;

use App\Models\SiteSetting;

class ContentModerationService
{
    /** Admin ayarı hiç kaydedilmemişse kullanılan varsayılan liste (Ayarlar > Moderasyon'dan değiştirilir) */
    private const DEFAULT_BLOCKED = 'orospu, orospu çocuğu, piç, siktir, sikerim, sikeyim, sikik, sikiş, yarrak, yarak, amcık, amına, amina, amını, amk, göt veren, götveren, götünü, ibne, puşt, pezevenk, gavat, kahpe, şerefsiz, namussuz, ananı sikeyim, ananı avradını';

    public function moderate(?string $text): array
    {
        $value = trim((string) $text);
        if ($value === '') {
            return [
                'blocked' => false,
                'reason' => null,
            ];
        }

        if (!$this->isEnabled('otomatikFiltre')) {
            return [
                'blocked' => false,
                'reason' => null,
            ];
        }

        if ($this->isEnabled('linkEngel') && preg_match('/https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|co|me|app|dev|ai|info|xyz)(\/|\b)/iu', $value)) {
            return [
                'blocked' => true,
                'reason' => 'Baglanti veya yonlendirme iceren icerikler su anda paylasilamaz.',
            ];
        }

        if ($this->isEnabled('kufurFiltre')) {
            foreach ($this->blockedWords() as $word) {
                if ($word !== '' && mb_stripos($value, $word) !== false) {
                    return [
                        'blocked' => true,
                        'reason' => 'Topluluk kurallarina aykiri ifade tespit edildi.',
                    ];
                }
            }
        }

        return [
            'blocked' => false,
            'reason' => null,
        ];
    }

    private function isEnabled(string $key): bool
    {
        $raw = SiteSetting::query()->where('key', $key)->value('value');

        if (is_bool($raw)) {
            return $raw;
        }

        $normalized = mb_strtolower(trim((string) $raw));

        return in_array($normalized, ['1', 'true', 'evet', 'on', 'aktif'], true);
    }

    private function blockedWords(): array
    {
        $raw = SiteSetting::query()->where('key', 'yasakliKelimeler')->value('value');

        if ($raw === null) {
            $raw = self::DEFAULT_BLOCKED;
        }

        if (is_array($raw)) {
            return collect($raw)
                ->map(fn ($word) => trim((string) $word))
                ->filter()
                ->unique()
                ->values()
                ->all();
        }

        $decoded = json_decode((string) $raw, true);
        if (is_array($decoded)) {
            return collect($decoded)
                ->map(fn ($word) => trim((string) $word))
                ->filter()
                ->unique()
                ->values()
                ->all();
        }

        return collect(preg_split('/[\r\n,;]+/', (string) $raw) ?: [])
            ->map(fn ($word) => trim((string) $word))
            ->filter()
            ->unique()
            ->values()
            ->all();
    }
}
