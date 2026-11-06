<?php
namespace Database\Seeders;

use App\Models\{Room, RoomCategory, User};
use App\Services\DemoLiveRoomService;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DemoLiveRoomSeeder extends Seeder
{
    public ?Room $room = null;

    public function run(?int $ownerId = null): void
    {
        if (!$ownerId) throw new \InvalidArgumentException('Oda sahibinin kullanıcı ID değeri gerekli.');
        app(DemoLiveRoomService::class)->closeExpired();
        $this->room = DB::transaction(function () use ($ownerId) {
            $owner = User::query()->lockForUpdate()->findOrFail($ownerId);
            if ($owner->is_banned || $owner->is_suspended) {
                throw new \InvalidArgumentException('Bu hesap oda sahibi olamaz.');
            }
            $existing = Room::where('user_id', $ownerId)->where('room_id', 'like', 'demo-live-%')
                ->where('is_ended', false)->where('created_at', '>', now()->subMinutes(20))->first();
            if ($existing) return $existing;
            $category = RoomCategory::firstOrCreate(['title' => 'Deneme']);
            return Room::create([
                'room_id' => 'demo-live-'.Str::uuid(),
                'room_title' => 'Deneme',
                'description' => 'Canlı sohbet deneme odası. Oluşturulduktan 20 dakika sonra otomatik kapanır.',
                'category_id' => $category->id, 'user_id' => $ownerId, 'tags' => [],
                'max_participants' => 10, 'room_mode' => 'live', 'is_ended' => false,
                'allow_anonymous' => false, 'allow_mic' => true, 'allow_questions' => true,
                'allow_donation' => false, 'join_window_opened_at' => now(),
                'scheduled_at' => null, 'owner_left_at' => null,
            ]);
        });
    }
}
