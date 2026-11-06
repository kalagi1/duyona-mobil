<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/**
 * Multipart dosya yuklemesi ($_FILES) sunucu yapilandirmasi yuzunden
 * bazi ortamlarda calismiyor ("The media failed to upload").
 *
 * Bu yardimci, istemcinin gonderdigi base64 (veya data: URI) gorseli/videoyu
 * gecici bir dosyaya yazip Illuminate\Http\UploadedFile (test modunda) olarak
 * dondurur; boylece controller'lardaki mevcut ->store()/->get()/->getMimeType()
 * kodu HIC DEGISMEDEN calismaya devam eder ve $_FILES tamamen atlanir.
 */
class Base64Media
{
    private const EXT_BY_MIME = [
        'image/jpeg' => 'jpg',
        'image/jpg' => 'jpg',
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/heic' => 'heic',
        'image/heif' => 'heif',
        'image/gif' => 'gif',
        'video/mp4' => 'mp4',
        'video/quicktime' => 'mov',
        'video/x-m4v' => 'm4v',
        'audio/mpeg' => 'mp3',
        'audio/mp4' => 'm4a',
        'audio/aac' => 'aac',
        'audio/wav' => 'wav',
        'audio/x-wav' => 'wav',
        'audio/webm' => 'webm',
        'application/pdf' => 'pdf',
    ];

    /**
     * @param  string|null  $payload  data: URI veya cıplak base64
     * @param  string  $baseName  gecici dosya adi on eki
     */
    public static function toUploadedFile(?string $payload, string $baseName = 'upload'): ?UploadedFile
    {
        $payload = is_string($payload) ? trim($payload) : '';
        if ($payload === '') {
            return null;
        }

        $mime = null;
        $base64 = $payload;

        if (Str::startsWith($payload, 'data:')) {
            // data:image/jpeg;base64,XXXX
            if (preg_match('/^data:([^;,]+)?(;base64)?,(.*)$/is', $payload, $m)) {
                $mime = $m[1] !== '' ? strtolower($m[1]) : null;
                $base64 = $m[3];
            }
        }

        $base64 = str_replace(' ', '+', $base64);
        $binary = base64_decode($base64, true);
        if ($binary === false || $binary === '' || strlen($binary) < 16) {
            return null;
        }

        if (!$mime) {
            $mime = self::sniffMime($binary);
        }
        $extension = self::EXT_BY_MIME[$mime] ?? 'bin';

        $tmpPath = tempnam(sys_get_temp_dir(), 'b64_');
        if ($tmpPath === false) {
            return null;
        }
        file_put_contents($tmpPath, $binary);

        $originalName = Str::slug($baseName) ?: 'upload';
        $originalName .= '-' . Str::random(6) . '.' . $extension;

        // 4. arg = error (UPLOAD_ERR_OK), 5. arg = test:true -> isValid() -> true
        return new UploadedFile($tmpPath, $originalName, $mime ?: null, null, true);
    }

    /** İlk baytlardan kaba MIME tahmini (finfo yoksa da calisir). */
    private static function sniffMime(string $binary): ?string
    {
        if (function_exists('finfo_open')) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo) {
                $detected = finfo_buffer($finfo, $binary) ?: null;
                finfo_close($finfo);
                if ($detected) {
                    return strtolower($detected);
                }
            }
        }

        $head = substr($binary, 0, 16);
        if (Str::startsWith($head, "\xFF\xD8\xFF")) {
            return 'image/jpeg';
        }
        if (Str::startsWith($head, "\x89PNG\r\n\x1a\n")) {
            return 'image/png';
        }
        if (Str::startsWith($head, 'RIFF') && substr($binary, 8, 4) === 'WEBP') {
            return 'image/webp';
        }
        if (substr($binary, 4, 4) === 'ftyp') {
            return 'video/mp4';
        }
        if (Str::startsWith($head, 'ID3') || Str::startsWith($head, "\xFF\xFB")) {
            return 'audio/mpeg';
        }

        return null;
    }
}
