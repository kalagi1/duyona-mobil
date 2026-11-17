<?php

namespace App\Services;

use App\Models\User;
use App\Models\UserDeviceToken;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Schema;

class PushCampaignService
{
    public function __construct(private ?string $campaignDirectory = null) {}

    private function directory(): string
    {
        $path = $this->campaignDirectory ?? storage_path('app/private/push-campaigns');
        if (!is_dir($path) && !mkdir($path, 0700, true) && !is_dir($path)) {
            throw new \RuntimeException('Bildirim kayıt dizini oluşturulamadı.');
        }
        return $path;
    }

    public function tokens(?int $userId = null, bool $respectMarketingConsent = false, ?string $segment = null): array
    {
        return UserDeviceToken::query()->when($userId !== null, fn ($q) => $q->where('user_id', $userId))
            ->when($segment !== null && $segment !== 'all', fn ($q) => $q->whereIn('user_id', $this->segmentUserIds($segment)))
            ->when($respectMarketingConsent && Schema::hasTable('user_notification_preferences'), fn($q) => $q
                ->whereExists(fn($pref) => $pref->selectRaw('1')->from('user_notification_preferences')
                    ->whereColumn('user_notification_preferences.user_id','user_device_tokens.user_id')
                    ->where('push_enabled',true)->where('marketing_enabled',true)))
            ->whereNotNull('expo_push_token')->distinct()->pluck('expo_push_token')
            ->filter(fn ($token) => ExpoPushService::isExpoToken($token) || FirebasePushService::isToken($token))
            ->values()->all();
    }

    private function locked(string $id, callable $callback): array
    {
        abort_unless(Str::isUuid($id), 404);
        $path = $this->directory().'/'.$id.'.json';
        $lock = fopen($this->directory().'/'.$id.'.lock', 'c');
        if (!$lock) throw new \RuntimeException('Gönderim kilidi oluşturulamadı.');
        if (!flock($lock, LOCK_EX | LOCK_NB)) { fclose($lock); abort(409, 'Bu gönderim şu anda işleniyor.'); }
        try {
            $state = is_file($path) ? json_decode(file_get_contents($path), true, 512, JSON_THROW_ON_ERROR) : null;
            $save = function (array $value) use ($path) {
                $temporary = $path.'.tmp';
                if (file_put_contents($temporary, json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)) === false || !rename($temporary, $path)) {
                    throw new \RuntimeException('Gönderim kaydı yazılamadı.');
                }
                chmod($path, 0600);
            };
            return $callback($state, $save);
        } finally { flock($lock, LOCK_UN); fclose($lock); }
    }

    /** Hedef kitle: psychologists | room_managers | users (banli/askidaki hesaplar haric). Alt sorgu doner. */
    public function segmentUserIds(string $segment)
    {
        $users = User::query()->where('is_banned', false)->where('is_suspended', false);
        if ($segment === 'psychologists') {
            $users->where('role', 'psychologist');
        } elseif ($segment === 'room_managers') {
            $users->where('role', 'user')->where('is_room_manager_candidate', true);
        } else {
            $users->where('role', 'user')->where(fn ($q) => $q->where('is_room_manager_candidate', false)->orWhereNull('is_room_manager_candidate'));
        }

        return $users->select('id');
    }

    public function create(int $adminId, string $id, string $title, string $body, bool $test, string $audience = 'all'): array
    {
        return $this->locked($id, function ($state, $save) use ($adminId, $id, $title, $body, $test, $audience) {
            if ($state) {
                abort_unless($state['admin_id'] === $adminId, 403);
                abort_unless($state['title'] === $title && $state['body'] === $body && $state['test'] === $test, 409, 'Bu gönderim kimliği daha önce kullanıldı.');
                return $this->summary($state);
            }
            $tokens = $this->tokens($test ? $adminId : null, !$test, $test ? null : $audience);
            abort_if(!$tokens, 422, $test ? 'Admin hesabının kayıtlı telefonu yok. Aynı hesapla mobil uygulamaya girip bildirim izni ver.' : 'Gönderilebilecek kayıtlı cihaz yok.');
            $state = ['id'=>$id, 'admin_id'=>$adminId, 'title'=>$title, 'body'=>$body, 'test'=>$test,
                'created_at'=>now()->toIso8601String(), 'devices'=>array_map(fn ($token) => ['token'=>$token, 'status'=>'pending'], $tokens)];
            $save($state);
            return $this->summary($state);
        });
    }

    public function status(int $adminId, string $id): array
    {
        return $this->locked($id, function ($state) use ($adminId) {
            abort_unless($state, 404); abort_unless($state['admin_id'] === $adminId, 403);
            return $this->summary($state);
        });
    }

    public function sendBatch(int $adminId, string $id): array
    {
        return $this->locked($id, function ($state, $save) use ($adminId) {
            abort_unless($state, 404); abort_unless($state['admin_id'] === $adminId, 403);
            $indexes = [];
            $firebaseIndexes = [];
            foreach ($state['devices'] as $index => $device) {
                if ($device['status'] !== 'pending') continue;
                if (FirebasePushService::isToken($device['token'])) {
                    if (count($firebaseIndexes) < 3) $firebaseIndexes[] = $index;
                } elseif (count($indexes) < 100) {
                    $indexes[] = $index;
                }
                if (count($indexes) === 100 && count($firebaseIndexes) === 3) break;
            }
            if (!$indexes && !$firebaseIndexes) return $this->summary($state);
            // Persist before the network call. A crash/timeout must not resend the same batch.
            foreach (array_merge($indexes, $firebaseIndexes) as $i) $state['devices'][$i]['status'] = 'uncertain';
            $save($state);
            $message = fn ($i) => [
                'to'=>$state['devices'][$i]['token'], 'title'=>$state['title'], 'body'=>$state['body'],
                'sound'=>'default', 'priority'=>'high', 'ttl'=>86400,
                'data'=>['type'=>'app_announcement', 'campaign_id'=>$state['id']],
            ];
            $firebase = app(FirebasePushService::class);
            foreach ($firebaseIndexes as $i) {
                $state['devices'][$i] = array_merge($state['devices'][$i], $firebase->send($message($i)));
            }
            $save($state);
            if (!$indexes) return $this->summary($state);

            $messages = array_map($message, $indexes);
            try {
                $response = Http::acceptJson()->asJson()->connectTimeout(5)->timeout(15)
                    ->post('https://exp.host/--/api/v2/push/send', $messages);
                $tickets = $response->json('data');
                foreach ($indexes as $position => $i) {
                    $ticket = is_array($tickets) ? ($tickets[$position] ?? null) : null;
                    if ($response->successful() && ($ticket['status'] ?? null) === 'ok' && !empty($ticket['id'])) {
                        $state['devices'][$i]['status'] = 'accepted';
                        $state['devices'][$i]['ticket'] = $ticket['id'];
                    } elseif ($response->successful() && ($ticket['status'] ?? null) === 'error') {
                        $state['devices'][$i]['status'] = 'failed';
                        $state['devices'][$i]['error'] = $ticket['details']['error'] ?? 'ExpoRejected';
                        if (($ticket['details']['error'] ?? null) === 'DeviceNotRegistered') {
                            UserDeviceToken::where('expo_push_token', $state['devices'][$i]['token'])->delete();
                        }
                    } elseif (in_array($response->status(), [400, 401, 403, 413, 422, 429])) {
                        $state['devices'][$i]['status'] = 'failed';
                        $state['devices'][$i]['error'] = 'HTTP '.$response->status();
                    }
                }
            } catch (\Illuminate\Http\Client\ConnectionException $error) {
                // Delivery is uncertain. Do not automatically duplicate the announcement.
            }
            $save($state);
            return $this->summary($state);
        });
    }

    public function receipts(int $adminId, string $id): array
    {
        return $this->locked($id, function ($state, $save) use ($adminId) {
            abort_unless($state, 404); abort_unless($state['admin_id'] === $adminId, 403);
            $indexes = [];
            foreach ($state['devices'] as $i => $device) {
                if ($device['status'] === 'accepted' && isset($device['ticket'])) $indexes[] = $i;
            }
            usort($indexes, fn ($a, $b) => ($state['devices'][$a]['checked_at'] ?? 0) <=> ($state['devices'][$b]['checked_at'] ?? 0));
            $indexes = array_slice($indexes, 0, 1000);
            if (!$indexes) return $this->summary($state);
            $response = Http::acceptJson()->asJson()->connectTimeout(5)->timeout(15)->post('https://exp.host/--/api/v2/push/getReceipts', [
                'ids'=>array_map(fn ($i) => $state['devices'][$i]['ticket'], $indexes),
            ]);
            abort_unless($response->successful(), 502, 'Teslim raporu alınamadı. Daha sonra tekrar deneyin.');
            $receipts = $response->json('data') ?? [];
            foreach ($indexes as $i) {
                $state['devices'][$i]['checked_at'] = microtime(true);
                $receipt = $receipts[$state['devices'][$i]['ticket']] ?? [];
                if (($receipt['status'] ?? null) === 'ok') $state['devices'][$i]['status'] = 'provider';
                if (($receipt['status'] ?? null) === 'error') {
                    $state['devices'][$i]['status'] = 'failed';
                    $state['devices'][$i]['error'] = $receipt['details']['error'] ?? 'ReceiptError';
                    if (($receipt['details']['error'] ?? null) === 'DeviceNotRegistered') {
                        UserDeviceToken::where('expo_push_token', $state['devices'][$i]['token'])->delete();
                    }
                }
            }
            $save($state);
            return $this->summary($state);
        });
    }

    private function summary(array $state): array
    {
        $counts = array_fill_keys(['pending','accepted','provider','failed','uncertain'], 0);
        $errors = [];
        foreach ($state['devices'] as $device) {
            $counts[$device['status']]++;
            if (isset($device['error'])) $errors[$device['error']] = ($errors[$device['error']] ?? 0) + 1;
        }
        return array_merge(array_intersect_key($state, array_flip(['id','title','body','test','created_at'])),
            ['total'=>count($state['devices']), 'counts'=>$counts, 'errors'=>$errors]);
    }
}
