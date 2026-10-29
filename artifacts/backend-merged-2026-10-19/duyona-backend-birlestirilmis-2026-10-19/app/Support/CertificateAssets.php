<?php

namespace App\Support;

use App\Models\Certificate;
use Illuminate\Support\Facades\Http;

class CertificateAssets
{
    public static function certificateNumber(Certificate $certificate): string
    {
        return 'DYN-MY-' . str_pad((string) $certificate->id, 6, '0', STR_PAD_LEFT);
    }

    public static function publicDownloadSignature(Certificate $certificate): string
    {
        return hash_hmac(
            'sha256',
            implode('|', [$certificate->id, $certificate->user_id, $certificate->course_id]),
            (string) config('app.key')
        );
    }

    public static function publicDownloadUrl(Certificate $certificate): string
    {
        $base = rtrim((string) config('app.public_url', config('app.url')), '/');
        $path = '/' . trim((string) config('app.certificate_verification_path', '/sertifika'), '/');

        return $base . $path . '/' . $certificate->id . '/' . static::publicDownloadSignature($certificate);
    }

    public static function qrImageDataUri(Certificate $certificate): ?string
    {
        $response = Http::timeout(10)->get('https://quickchart.io/qr', [
            'text' => static::publicDownloadUrl($certificate),
            'size' => 220,
            'margin' => 1,
            'format' => 'png',
        ]);

        if (!$response->successful()) {
            return null;
        }

        return 'data:image/png;base64,' . base64_encode($response->body());
    }
}
