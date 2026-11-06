<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Certificate;
use App\Models\User;
use App\Support\CertificateAssets;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\PersonalAccessToken;
use Barryvdh\DomPDF\Facade\Pdf;

class CertificateController extends Controller
{
    public function index(Request $request)
    {
        $certificates = $request->user()->certificates()->with('course')->get()->map(function ($certificate) {
            return [
                'id' => $certificate->id,
                'course_id' => $certificate->course_id,
                'course_title' => $certificate->course?->title,
                'issued_at' => $certificate->issued_at,
                'file_url' => $certificate->file_path ? '/api/certificates/' . $certificate->id . '/download' : null,
                'public_file_url' => CertificateAssets::publicDownloadUrl($certificate),
                'certificate_no' => CertificateAssets::certificateNumber($certificate),
            ];
        });

        return response()->json($certificates);
    }

    public function publicDownload(Request $request, $certificateId, string $signature)
    {
        $certificate = Certificate::query()
            ->where('id', $certificateId)
            ->with(['course', 'user'])
            ->firstOrFail();

        abort_unless(
            hash_equals(CertificateAssets::publicDownloadSignature($certificate), $signature),
            403,
            'Geçersiz sertifika bağlantısı.'
        );

        $this->ensureCertificateFile($certificate, $certificate->user);

        if (!$certificate->file_path) {
            abort(404, 'Sertifika dosyası bulunamadı.');
        }

        $path = Storage::disk('public')->path($certificate->file_path);
        if (!is_file($path)) {
            abort(404, 'Sertifika dosyası bulunamadı.');
        }

        return response()->file($path, [
            'Content-Disposition' => 'inline; filename="' . basename($certificate->file_path) . '"',
        ]);
    }

    public function publicView(Request $request, $certificateId, string $signature)
    {
        $certificate = Certificate::query()
            ->where('id', $certificateId)
            ->with(['course', 'user'])
            ->firstOrFail();

        abort_unless(
            hash_equals(CertificateAssets::publicDownloadSignature($certificate), $signature),
            403,
            'Geçersiz sertifika bağlantısı.'
        );

        $this->ensureCertificateFile($certificate, $certificate->user);

        return response()->json([
            'id' => $certificate->id,
            'title' => $certificate->course?->title ?: 'Duyona Sertifikası',
            'certificate_no' => CertificateAssets::certificateNumber($certificate),
            'issued_at' => optional($certificate->issued_at)->toIso8601String(),
            'issued_at_label' => optional($certificate->issued_at)->locale('tr')->translatedFormat('d F Y'),
            'public_file_url' => CertificateAssets::publicDownloadUrl($certificate),
            'verification_url' => CertificateAssets::publicDownloadUrl($certificate),
            'recipient' => [
                'id' => $certificate->user?->id,
                'name' => $certificate->user?->full_name ?: $certificate->user?->name ?: $certificate->user?->username ?: 'Duyona Kullanıcısı',
                'email' => $certificate->user?->email,
            ],
            'course' => [
                'id' => $certificate->course?->id,
                'title' => $certificate->course?->title,
            ],
            'is_valid' => true,
        ]);
    }

    public function download(Request $request, $certificateId)
    {
        $user = $this->resolveAuthenticatedUser($request);
        if (!$user) {
            abort(401, 'Token gerekli.');
        }

        $certificate = Certificate::query()
            ->where('id', $certificateId)
            ->where('user_id', $user->id)
            ->with('course')
            ->firstOrFail();

        $this->ensureCertificateFile($certificate, $user);

        if (!$certificate->file_path) {
            abort(404, 'Sertifika dosyası bulunamadı.');
        }

        $path = Storage::disk('public')->path($certificate->file_path);
        if (!is_file($path)) {
            abort(404, 'Sertifika dosyası bulunamadı.');
        }

        return response()->file($path, [
            'Content-Disposition' => 'inline; filename="' . basename($certificate->file_path) . '"',
        ]);
    }

    private function resolveAuthenticatedUser(Request $request): ?User
    {
        $user = $request->user();
        if ($user instanceof User) {
            return $user;
        }

        $token = $request->query('token');
        if (!$token) {
            return null;
        }

        $accessToken = PersonalAccessToken::findToken($token);
        $tokenable = $accessToken?->tokenable;

        return $tokenable instanceof User ? $tokenable : null;
    }

    private function ensureCertificateFile(Certificate $certificate, User $user): void
    {
        if (!$certificate->course) {
            return;
        }

        $filePath = 'certificates/' . $certificate->id . '.pdf';
        $pdf = Pdf::loadView('certificates.template', [
            'user' => $user,
            'course' => $certificate->course,
            'issued_at' => $certificate->issued_at ?? Carbon::now(),
            'certificateNo' => CertificateAssets::certificateNumber($certificate),
            'verificationUrl' => CertificateAssets::publicDownloadUrl($certificate),
            'qrImageDataUri' => CertificateAssets::qrImageDataUri($certificate),
        ])->output();

        Storage::disk('public')->put($filePath, $pdf);
        $certificate->update([
            'file_path' => $filePath,
            'issued_at' => $certificate->issued_at ?? Carbon::now(),
        ]);
        $certificate->refresh();
    }
}
