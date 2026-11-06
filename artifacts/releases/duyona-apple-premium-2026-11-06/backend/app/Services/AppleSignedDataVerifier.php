<?php
namespace App\Services;

use RuntimeException;
use Symfony\Component\Process\Process;

class AppleSignedDataVerifier
{
    public static function base64url(string $bytes): string { return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '='); }
    private function decode(string $value): string
    {
        $bytes = base64_decode(strtr($value, '-_', '+/'), true);
        if ($bytes === false) throw new RuntimeException('Apple imzasi gecersiz.');
        return $bytes;
    }
    public static function rawSignature(string $der): string
    {
        if (strlen($der) < 8 || ord($der[0]) !== 48 || ord($der[2]) !== 2) throw new RuntimeException('ES256 imzasi gecersiz.');
        $rLength = ord($der[3]); $r = substr($der, 4, $rLength); $offset = 4 + $rLength;
        if (!isset($der[$offset + 1]) || ord($der[$offset]) !== 2) throw new RuntimeException('ES256 imzasi gecersiz.');
        $s = substr($der, $offset + 2, ord($der[$offset + 1]));
        $r = ltrim($r, "\0"); $s = ltrim($s, "\0");
        if (strlen($r) > 32 || strlen($s) > 32) throw new RuntimeException('ES256 imzasi gecersiz.');
        return str_pad($r, 32, "\0", STR_PAD_LEFT).str_pad($s, 32, "\0", STR_PAD_LEFT);
    }
    private function derSignature(string $raw): string
    {
        if (strlen($raw) !== 64) throw new RuntimeException('Apple imzasi gecersiz.');
        $parts = [];
        foreach (str_split($raw, 32) as $part) {
            $part = ltrim($part, "\0") ?: "\0";
            if (ord($part[0]) > 127) $part = "\0".$part;
            $parts[] = "\x02".chr(strlen($part)).$part;
        }
        $body = implode('', $parts);
        return "\x30".chr(strlen($body)).$body;
    }
    public function verify(string $jws): array
    {
        $parts = explode('.', $jws);
        if (count($parts) !== 3 || strlen($jws) > 64000) throw new RuntimeException('Apple imzasi gecersiz.');
        $header = json_decode($this->decode($parts[0]), true, 16, JSON_THROW_ON_ERROR);
        $payload = json_decode($this->decode($parts[1]), true, 32, JSON_THROW_ON_ERROR);
        if (($header['alg'] ?? '') !== 'ES256' || count($header['x5c'] ?? []) !== 3 || !is_array($payload)) throw new RuntimeException('Apple sertifika zinciri gecersiz.');
        $certs = array_map(fn ($der) => "-----BEGIN CERTIFICATE-----\n".chunk_split(base64_encode($this->decode($der)), 64, "\n")."-----END CERTIFICATE-----\n", $header['x5c']);
        $leaf = openssl_x509_parse($certs[0]); $intermediate = openssl_x509_parse($certs[1]);
        if (!isset($leaf['extensions']['1.2.840.113635.100.6.11.1'], $intermediate['extensions']['1.2.840.113635.100.6.2.1'])) throw new RuntimeException('Apple imza sertifikasi gecersiz.');
        $signedAt = (int) ($payload['signedDate'] ?? 0);
        if ($signedAt <= 0 || $signedAt > (time() + 300) * 1000) throw new RuntimeException('Apple imza tarihi gecersiz.');
        $leafFile = tempnam(sys_get_temp_dir(), 'apple-leaf-'); $chainFile = tempnam(sys_get_temp_dir(), 'apple-chain-');
        try {
            file_put_contents($leafFile, $certs[0]); file_put_contents($chainFile, $certs[1]);
            // Trust only our bundled Apple root, never the root supplied by the caller.
            $process = new Process(['openssl', 'verify', '-x509_strict', '-attime', (string) intdiv($signedAt, 1000), '-purpose', 'any', '-CAfile', config('apple-premium.root_certificate'), '-untrusted', $chainFile, $leafFile]);
            $process->setTimeout(5)->run();
            if (!$process->isSuccessful()) throw new RuntimeException('Apple sertifika zinciri dogrulanamadi.');
        } finally { @unlink($leafFile); @unlink($chainFile); }
        if (openssl_verify($parts[0].'.'.$parts[1], $this->derSignature($this->decode($parts[2])), $certs[0], OPENSSL_ALGO_SHA256) !== 1) throw new RuntimeException('Apple imzasi dogrulanamadi.');
        return $payload;
    }
}
