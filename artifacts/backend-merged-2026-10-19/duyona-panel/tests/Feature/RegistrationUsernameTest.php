<?php

namespace Tests\Feature;

use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class RegistrationUsernameTest extends TestCase
{
    public function test_registration_endpoints_reject_unsupported_username_characters(): void
    {
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
        Schema::create('users', function (Blueprint $table): void {
            $table->id();
            $table->string('username')->unique();
            $table->string('email')->unique();
            $table->softDeletes();
        });

        $payload = ['name' => 'Çağrı Öztürk', 'email' => 'user@example.com', 'password' => 'example-only'];
        foreach (['Çağrı', 'deniz-ali', 'deniz ali', 'deniz/ali', '🌿'] as $username) {
            foreach (['/api/register', '/api/check-register', '/api/check-username'] as $endpoint) {
                $this->postJson($endpoint, [...$payload, 'username' => $username])
                    ->assertUnprocessable()
                    ->assertJsonValidationErrors('username');
            }
        }

        $valid = [...$payload, 'username' => 'Deniz_23.k'];
        $this->postJson('/api/check-register', $valid)->assertOk()->assertJsonPath('data.username', 'Deniz_23.k');
        $this->postJson('/api/check-username', $valid)->assertOk();
        $this->assertDatabaseCount('users', 0);
    }
}
