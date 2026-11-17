<?php

namespace Tests\Feature;

use Tests\TestCase;

class ShareLinkTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        config(['app.key' => 'base64:'.base64_encode(random_bytes(32))]);
    }

    public function test_post_landing_keeps_the_selected_media_on_the_app_link(): void
    {
        $this->get('/share/post/42?media=video&media_index=2')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex')
            ->assertSee('duyonaexpo2://public/share/post/42?media=video&amp;media_index=2', false)
            ->assertSee('https://api.duyona.com/public/share/post/42?media=video&amp;media_index=2', false)
            ->assertSee('id6766045251')
            ->assertSee('id=com.duyonaPsyApp');
    }

    public function test_profiles_and_rooms_use_fixed_routes_without_echoing_untrusted_queries(): void
    {
        $this->get('/share/profile/21?media=video&next=https://other.example')
            ->assertOk()
            ->assertSee('href="duyonaexpo2://public/share/profile/21"', false)
            ->assertDontSee('other.example');

        $this->get('/share/room/024be007-15c9-4707-a0a0-b59bed4892bd')
            ->assertOk()
            ->assertSee('duyonaexpo2://public/share/room/024be007-15c9-4707-a0a0-b59bed4892bd');
    }

    public function test_invalid_share_destinations_and_media_parameters_are_handled(): void
    {
        $this->get('/share/post/abc')->assertNotFound();
        $this->get('/share/settings/41')->assertNotFound();
        $this->get('/share/post/41?media=image&media_index[]=7')
            ->assertOk()
            ->assertSee('media=image&amp;media_index=0', false);
    }
}
