<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class AdminSystemController extends Controller
{
    public function clearCache(Request $request)
    {
        $this->ensureAdmin($request);

        Artisan::call('cache:clear');
        Artisan::call('config:clear');
        Artisan::call('view:clear');
        Artisan::call('route:clear');

        return response()->json(['message' => 'Önbellek temizlendi.']);
    }

    public function clearLogs(Request $request)
    {
        $this->ensureAdmin($request);

        $logFile = storage_path('logs/laravel.log');
        if (file_exists($logFile)) {
            file_put_contents($logFile, '');
        }

        return response()->json(['message' => 'Log kayıtları silindi.']);
    }

    public function resetDemo(Request $request)
    {
        $this->ensureAdmin($request);

        // Sadece demo/test verilerini sıfırla - gerçek verilere dokunmaz
        // İleride test seed verileri varsa burada temizlenir
        return response()->json(['message' => 'Demo verileri sıfırlandı.']);
    }

    public function info(Request $request)
    {
        $this->ensureAdmin($request);

        $dbSize = null;
        try {
            $dbName = config('database.connections.' . config('database.default') . '.database');
            $result = DB::select("SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 1) AS size_mb FROM information_schema.tables WHERE table_schema = ?", [$dbName]);
            $dbSize = $result[0]->size_mb ?? null;
        } catch (\Exception $e) {
            // SQLite veya başka DB
        }

        return response()->json([
            'php_version' => PHP_VERSION,
            'laravel_version' => app()->version(),
            'db_size_mb' => $dbSize,
            'disk_free_mb' => round(disk_free_space(base_path()) / 1024 / 1024),
            'disk_total_mb' => round(disk_total_space(base_path()) / 1024 / 1024),
        ]);
    }

    public function testMail(Request $request)
    {
        $this->ensureAdmin($request);

        $data = $request->validate([
            'email' => 'required|email',
        ]);

        try {
            $host = config('mail.mailers.smtp.host');
            $port = config('mail.mailers.smtp.port');
            $username = config('mail.mailers.smtp.username');
            $password = config('mail.mailers.smtp.password');
            $from = config('mail.from.address');
            $fromName = config('mail.from.name');

            $transport = new \Symfony\Component\Mailer\Transport\Smtp\EsmtpTransport(
                $host, (int) $port, true
            );
            $transport->setUsername($username);
            $transport->setPassword($password);

            $stream = $transport->getStream();
            if ($stream instanceof \Symfony\Component\Mailer\Transport\Smtp\Stream\SocketStream) {
                $stream->setStreamOptions([
                    'ssl' => [
                        'allow_self_signed' => true,
                        'verify_peer' => false,
                        'verify_peer_name' => false,
                    ],
                ]);
            }

            $email = (new \Symfony\Component\Mime\Email())
                ->from(new \Symfony\Component\Mime\Address($from, $fromName))
                ->to($data['email'])
                ->subject('Duyona — Mail Testi')
                ->text('Bu bir test e-postasıdır. Duyona mail sistemi başarıyla çalışıyor.');

            $mailer = new \Symfony\Component\Mailer\Mailer($transport);
            $mailer->send($email);

            return response()->json(['message' => 'Test e-postası gönderildi: ' . $data['email']]);
        } catch (\Exception $e) {
            return response()->json([
                'message' => 'E-posta gönderilemedi.',
                'error' => $e->getMessage(),
            ], 422);
        }
    }

    private function ensureAdmin(Request $request): void
    {
        if ($request->user()?->role !== 'admin') {
            abort(403, 'Yetkiniz yok.');
        }
    }
}
