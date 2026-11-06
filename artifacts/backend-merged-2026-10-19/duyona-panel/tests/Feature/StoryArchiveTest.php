<?php

namespace Tests\Feature;

use App\Models\Story;
use App\Models\User;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;

class StoryArchiveTest extends StoryPublishingTest
{
    protected function setUp(): void
    {
        parent::setUp();
        (require database_path('migrations/2026_11_05_300000_add_story_safety_controls.php'))->up();
    }

    private function archived(int $owner, string $date): Story
    {
        Storage::disk('local')->put('story-media/archive.jpg', 'test media');
        $story = Story::create([
            'user_id' => $owner, 'media_type' => 'image', 'media_path' => 'pending',
            'media_disk' => 'local', 'media_storage_path' => 'story-media/archive.jpg',
            'close_friends_only' => true, 'audience' => 'close_friends', 'expires_at' => now()->subDay(),
        ]);
        $story->forceFill(['created_at' => $date])->save();

        return $story;
    }

    public function test_archive_uses_local_calendar_and_owner_scoped_media(): void
    {
        $this->travelTo(\Illuminate\Support\Carbon::parse('2026-11-04 22:00:00 UTC'));
        $mine = $this->archived(1, '2025-11-04 22:30:00');
        $foreign = $this->archived(2, '2025-11-04 22:30:00');
        $this->getJson('/api/stories/archive?timezone=Europe%2FIstanbul&memories=1')
            ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $mine->id);
        $this->getJson('/api/stories/archive?timezone=UTC&month=2025-11')
            ->assertOk()->assertJsonCount(1, 'items');
        $this->get("/api/stories/archive/{$mine->id}/media")->assertOk()->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->getJson("/api/stories/archive/{$foreign->id}/media")->assertNotFound();
        $this->getJson("/api/stories/{$mine->id}/media")->assertForbidden();
    }

    public function test_calendar_marks_days_beyond_the_first_page(): void
    {
        $this->archived(1, '2025-03-02 12:00:00');
        for ($index = 0; $index < 61; $index++) {
            $this->archived(1, '2025-03-03 12:00:00');
        }
        $page = $this->getJson('/api/stories/archive?timezone=UTC&month=2025-03')->assertOk()
            ->assertJsonCount(60, 'items')->json();
        $this->assertEqualsCanonicalizing([2, 3], $page['days']);
        $this->assertNotNull($page['next_cursor']);
    }

    public function test_bulk_delete_is_atomic_and_reshare_reuses_media_and_audience(): void
    {
        $first = $this->archived(1, '2025-03-04 12:00:00');
        $second = $this->archived(1, '2025-03-05 12:00:00');
        $foreign = $this->archived(2, '2025-03-04 12:00:00');
        $body = ['request_id' => 'test-request-id-2026'];
        $this->postJson("/api/stories/archive/{$foreign->id}/reshare", $body)->assertNotFound();
        $reshare = "/api/stories/archive/{$first->id}/reshare";
        $id = $this->postJson($reshare, $body)->assertOk()->json('story_id');
        $this->postJson($reshare, $body)->assertOk()->assertJsonPath('story_id', $id);
        $this->assertDatabaseHas('stories', ['id' => $id, 'audience' => 'close_friends', 'media_storage_path' => 'story-media/archive.jpg']);
        $this->postJson('/api/stories/archive/delete', ['ids' => [$first->id, $foreign->id]])->assertNotFound();
        $this->assertModelExists($first);
        $this->postJson('/api/stories/archive/delete', ['ids' => [$first->id, $second->id]])->assertOk();
        $this->assertModelMissing($first);
        $this->assertModelMissing($second);
        $this->get("/api/stories/{$id}/media")->assertOk();
    }
}
