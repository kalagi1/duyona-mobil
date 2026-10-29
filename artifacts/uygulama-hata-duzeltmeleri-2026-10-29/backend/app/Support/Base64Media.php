<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;

class Base64Media
{
    public static function toUploadedFile($value, string $prefix = 'upload', string $field = 'attachment_base64'): ?UploadedFile
    {
        if ($value === null || $value === '') return null;
        $invalid = fn () => ValidationException::withMessages([$field => 'Geçerli ve en fazla 10 MB bir dosya seçin.']);
        if (!is_string($value) || strlen($value) > 14 * 1024 * 1024 ||
            !preg_match('/^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+\/=\r\n]+)$/iD', $value, $parts)) {
            throw $invalid();
        }
        $bytes = base64_decode($parts[2], true);
        if ($bytes === false || strlen($bytes) === 0 || strlen($bytes) > 10 * 1024 * 1024) throw $invalid();
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->buffer($bytes);
        $extensions = ['image/jpeg'=>'jpg', 'image/png'=>'png', 'image/webp'=>'webp', 'image/gif'=>'gif',
            'application/pdf'=>'pdf', 'video/mp4'=>'mp4', 'audio/mpeg'=>'mp3', 'audio/mp4'=>'m4a',
            'audio/aac'=>'aac', 'audio/x-m4a'=>'m4a', 'audio/wav'=>'wav', 'audio/x-wav'=>'wav',
            'audio/webm'=>'webm', 'video/webm'=>'webm'];
        if (!isset($extensions[$mime])) throw $invalid();
        $path = tempnam(sys_get_temp_dir(), 'duyona-media-');
        if ($path === false) throw new \RuntimeException('Dosya hazırlanamadı.');
        register_shutdown_function(static function () use ($path) { if (is_file($path)) unlink($path); });
        if (file_put_contents($path, $bytes) === false) throw new \RuntimeException('Dosya hazırlanamadı.');
        return new UploadedFile($path, $prefix.'.'.$extensions[$mime], $mime, null, true);
    }
}
