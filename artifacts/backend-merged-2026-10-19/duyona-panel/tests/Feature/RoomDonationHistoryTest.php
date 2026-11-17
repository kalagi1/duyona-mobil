<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RoomDonationHistoryTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('profile_image')->nullable();
            $table->softDeletes();
        });

        Schema::create('paytr_payment_sessions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('psychologist_id');
            $table->string('payment_type');
            $table->string('status');
            $table->decimal('amount_paid');
            $table->string('note');
            $table->timestamp('paid_at');
        });

        Schema::create('premium_payments', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('plan_code');
            $table->string('status');
            $table->decimal('amount');
            $table->json('meta');
            foreach (['plan_name', 'merchant_oid', 'checkout_token', 'provider', 'currency', 'store_product_id', 'store_package_name', 'store_purchase_token', 'provider_order_id'] as $column) {
                $table->string($column)->nullable();
            }
            $table->timestamp('paid_at');
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
        });

        DB::table('users')->insert([
            ['id' => 1, 'name' => 'Yönetici', 'profile_image' => null],
            ['id' => 2, 'name' => 'Bağışçı', 'profile_image' => 'profiles/donor.png'],
            ['id' => 3, 'name' => 'Diğer yönetici', 'profile_image' => null],
        ]);
    }

    public function test_donations_are_private_and_room_filter_uses_id_instead_of_title(): void
    {
        $payments = [
            [1, 'current-room', 1, 'paid'],
            [2, 'previous-room', 1, 'paid'],
            [3, 'current-room', 3, 'paid'],
            [4, 'current-room', 1, 'pending'],
            [5, null, 1, 'paid'],
        ];

        foreach ($payments as [$id, $roomId, $ownerId, $status]) {
            DB::table('premium_payments')->insert([
                'id' => $id,
                'user_id' => 2,
                'plan_code' => 'room_donation_50',
                'status' => $status,
                'amount' => 50,
                'meta' => json_encode([
                    'room_id' => $roomId,
                    'room_title' => 'Aynı oda adı',
                    'room_owner_user_id' => $ownerId,
                    'is_anonymous' => $id === 1,
                ]),
                'paid_at' => now()->subMinutes($id),
            ]);
        }

        DB::table('paytr_payment_sessions')->insert([
            'id' => 1,
            'user_id' => 2,
            'psychologist_id' => 1,
            'payment_type' => 'room_donation',
            'status' => 'paid',
            'amount_paid' => 50,
            'note' => '__room_donation__' . json_encode(['room_id' => 'current-room', 'room_title' => 'Aynı oda adı']),
            'paid_at' => now()->subDay(),
        ]);

        $url = '/api/earnings/room-donations';
        $this->getJson($url)->assertUnauthorized();
        Sanctum::actingAs(User::findOrFail(1));

        $this->getJson($url . '?room_id=current-room')
            ->assertOk()
            ->assertJsonCount(2, 'donations')
            ->assertJsonPath('donations.0.id', 'store-1')
            ->assertJsonPath('donations.0.donor_name', 'Rumuz')
            ->assertJsonPath('donations.0.donor_avatar', null)
            ->assertJsonPath('donations.1.id', 'paytr-1')
            ->assertJsonPath('donations.1.donor_name', 'Bağışçı');

        $this->getJson($url . '?room_id=unknown-room')
            ->assertOk()
            ->assertExactJson(['donations' => []]);

        $this->getJson($url)
            ->assertOk()
            ->assertJsonCount(4, 'donations')
            ->assertJsonPath('donations.1.room_id', 'previous-room')
            ->assertJsonPath('donations.2.room_id', null);
    }

    public function test_store_confirmation_keeps_the_rumuz_flag_and_id_on_retries(): void
    {
        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->string('room_id');
            $table->string('room_title');
            $table->unsignedBigInteger('user_id');
        });
        Schema::create('room_join_requests', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('room_id');
            $table->unsignedBigInteger('requester_id');
            $table->string('status');
            $table->boolean('is_anonymous');
        });
        Schema::create('user_notifications', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->string('title');
            $table->text('body');
            $table->json('data');
            $table->boolean('is_read');
            $table->timestamps();
        });
        DB::table('rooms')->insert([
            ['id' => 1, 'room_id' => 'current-room', 'room_title' => 'Sohbet', 'user_id' => 1],
            ['id' => 2, 'room_id' => 'other-room', 'room_title' => 'Diğer oda', 'user_id' => 3],
        ]);
        DB::table('room_join_requests')->insert([
            'room_id' => 1, 'requester_id' => 2, 'status' => 'approved', 'is_anonymous' => true,
        ]);
        config(['services.google_play.donation_50_product_id' => 'duyu_50']);
        $payload = ['room_id' => 'current-room', 'product_id' => 'duyu_50', 'purchase_token' => 'test-receipt', 'platform' => 'android'];
        $url = '/api/payments/store/room-donation/confirm';
        Sanctum::actingAs(User::findOrFail(2));

        $this->postJson($url, $payload)->assertOk()
            ->assertJsonPath('donation_id', 'store-1')
            ->assertJsonPath('is_anonymous', true);
        DB::table('room_join_requests')->update(['is_anonymous' => false]);
        $this->postJson($url, $payload)->assertOk()
            ->assertJsonPath('donation_id', 'store-1')
            ->assertJsonPath('is_anonymous', true);
        $this->postJson($url, [...$payload, 'room_id' => 'other-room'])->assertUnprocessable();
        $this->assertDatabaseCount('premium_payments', 1);
        $this->assertDatabaseCount('user_notifications', 1);
        $notification = DB::table('user_notifications')->first();
        $this->assertStringStartsWith('Rumuz ', $notification->body);
        $this->assertArrayNotHasKey('donor_user_id', json_decode($notification->data, true));

        Sanctum::actingAs(User::findOrFail(1));
        $this->getJson('/api/earnings/room-donations?room_id=current-room')->assertOk()
            ->assertJsonCount(1, 'donations')
            ->assertJsonPath('donations.0.id', 'store-1')
            ->assertJsonPath('donations.0.donor_name', 'Rumuz')
            ->assertJsonPath('donations.0.donor_avatar', null);
    }
}
