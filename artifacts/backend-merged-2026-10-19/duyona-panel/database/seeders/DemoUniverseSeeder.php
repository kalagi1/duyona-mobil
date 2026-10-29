<?php

namespace Database\Seeders;

use App\Models\Appointment;
use App\Models\Complaint;
use App\Models\ComplaintOffer;
use App\Models\CloseFriend;
use App\Models\DirectConversation;
use App\Models\DirectMessage;
use App\Models\Post;
use App\Models\PostComment;
use App\Models\PostCommentLike;
use App\Models\PostLike;
use App\Models\PostMedia;
use App\Models\PostSave;
use App\Models\Room;
use App\Models\RoomCategory;
use App\Models\RoomCategoryReminderPreference;
use App\Models\RoomJoinRequest;
use App\Models\RoomMessage;
use App\Models\RoomReminder;
use App\Models\RoomTag;
use App\Models\ServiceArea;
use App\Models\Story;
use App\Models\StoryView;
use App\Models\User;
use App\Models\UserCertificate;
use App\Models\UserEducation;
use App\Models\UserFollow;
use App\Models\UserNotification;
use Carbon\Carbon;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class DemoUniverseSeeder extends Seeder
{
    private const PASSWORD = '123456';
    private const EMAIL_DOMAIN = 'demo.seed.duyona';
    private const ASSET_ROOT = 'seed/demo-universe';

    public function run(): void
    {
        Storage::disk('public')->deleteDirectory(self::ASSET_ROOT);

        $this->cleanupPreviousDemoData();
        $this->cleanupRoomSeedData();

        $serviceAreas = $this->seedServiceAreas();
        $users = $this->seedUsers($serviceAreas);

        $this->seedFollowsAndCloseFriends($users);

        $mediaAssets = $this->seedSharedAssets();
        $posts = $this->seedPosts($users, $mediaAssets);
        $stories = $this->seedStories($users, $mediaAssets);
        $rooms = $this->seedRooms($users, $mediaAssets);

        $this->seedPostEngagement($users, $posts);
        $this->seedStoryViews($users, $stories);
        $this->seedAppointmentsAndRatings($users);
        $this->seedDirectMessages($users);
        $this->seedComplaintsAndOffers($users);
        $this->seedNotifications($users, $posts, $stories, $rooms);
        $this->refreshPsychologistRatings($users['psychologists'] ?? collect());
        $this->grantRoomPermissionToExistingAccounts();
    }

    private function grantRoomPermissionToExistingAccounts(): void
    {
        User::query()
            ->whereIn('email', [
                'islamoglu.abd@gmail.com',
            ])
            ->update([
                'can_create_room' => true,
            ]);
    }

    private function cleanupPreviousDemoData(): void
    {
        $blueprints = collect($this->userBlueprints());
        $emails = $blueprints->pluck('email')->all();
        $usernames = $blueprints->pluck('username')->all();
        $demoUsers = User::withTrashed()
            ->whereIn('email', $emails)
            ->orWhereIn('username', $usernames)
            ->get();
        if ($demoUsers->isEmpty()) {
            return;
        }

        $userIds = $demoUsers->pluck('id');
        $postIds = Post::query()->whereIn('user_id', $userIds)->pluck('id');
        $storyIds = Story::query()->whereIn('user_id', $userIds)->pluck('id');
        $roomIds = Room::query()->whereIn('user_id', $userIds)->pluck('id');
        $conversationIds = DB::table('direct_conversation_participants')->whereIn('user_id', $userIds)->pluck('conversation_id');
        $complaintIds = Complaint::query()->whereIn('user_id', $userIds)->pluck('id');

        PostLike::query()->whereIn('user_id', $userIds)->delete();
        PostLike::query()->whereIn('post_id', $postIds)->delete();
        PostSave::query()->whereIn('user_id', $userIds)->delete();
        PostSave::query()->whereIn('post_id', $postIds)->delete();
        PostComment::query()->whereIn('user_id', $userIds)->delete();
        PostComment::query()->whereIn('post_id', $postIds)->delete();
        StoryView::query()->whereIn('user_id', $userIds)->delete();
        StoryView::query()->whereIn('story_id', $storyIds)->delete();
        UserFollow::query()->whereIn('follower_id', $userIds)->orWhereIn('followed_id', $userIds)->delete();
        CloseFriend::query()->whereIn('user_id', $userIds)->orWhereIn('friend_id', $userIds)->delete();
        Appointment::query()->whereIn('user_id', $userIds)->orWhereIn('client_user_id', $userIds)->delete();
        RoomMessage::query()->whereIn('user_id', $userIds)->delete();
        RoomMessage::query()->whereIn('room_id', $roomIds)->delete();
        DirectMessage::query()->whereIn('user_id', $userIds)->delete();
        DirectMessage::query()->whereIn('conversation_id', $conversationIds)->delete();
        DB::table('direct_conversation_participants')->whereIn('user_id', $userIds)->delete();
        DB::table('direct_conversation_participants')->whereIn('conversation_id', $conversationIds)->delete();
        DirectConversation::query()->whereIn('id', $conversationIds)->delete();
        ComplaintOffer::query()->whereIn('complaint_id', $complaintIds)->delete();
        ComplaintOffer::query()->whereIn('psychologist_id', $userIds)->delete();
        Complaint::query()->whereIn('id', $complaintIds)->delete();
        UserEducation::query()->whereIn('user_id', $userIds)->delete();
        UserCertificate::query()->whereIn('user_id', $userIds)->delete();

        $this->deleteStoragePaths(PostMedia::query()->whereIn('post_id', $postIds)->pluck('path'));
        $this->deleteStoragePaths(Post::query()->whereIn('id', $postIds)->pluck('music_path'));
        $this->deleteStoragePaths(Story::query()->whereIn('id', $storyIds)->pluck('media_path'));
        $this->deleteStoragePaths(Room::query()->whereIn('id', $roomIds)->pluck('room_cover'));
        $this->deleteStoragePaths($demoUsers->pluck('profile_image'));
        $this->deleteStoragePaths($demoUsers->pluck('identity_image'));

        PostMedia::query()->whereIn('post_id', $postIds)->delete();
        Post::query()->whereIn('id', $postIds)->delete();
        Story::query()->whereIn('id', $storyIds)->delete();
        Room::query()->whereIn('id', $roomIds)->delete();

        DB::table('user_certificates')->whereIn('user_id', $userIds)->delete();
        UserNotification::query()->whereIn('user_id', $userIds)->delete();
        DB::table('user_device_tokens')->whereIn('user_id', $userIds)->delete();

        foreach ($demoUsers as $user) {
            $user->forceDelete();
        }
    }

    private function seedServiceAreas(): Collection
    {
        $areas = [
            ['title' => 'Anksiyete', 'icon' => 'leaf-outline'],
            ['title' => 'Depresyon', 'icon' => 'rainy-outline'],
            ['title' => 'Panik Atak', 'icon' => 'pulse-outline'],
            ['title' => 'Özgüven', 'icon' => 'sparkles-outline'],
            ['title' => 'İlişki Sorunları', 'icon' => 'heart-outline'],
            ['title' => 'Çocuk Psikolojisi', 'icon' => 'happy-outline'],
            ['title' => 'Ergen Psikolojisi', 'icon' => 'people-outline'],
            ['title' => 'Travma', 'icon' => 'shield-outline'],
            ['title' => 'Öfke Yönetimi', 'icon' => 'flame-outline'],
            ['title' => 'Uyku Problemleri', 'icon' => 'moon-outline'],
        ];

        return collect($areas)->map(function (array $area) {
            return ServiceArea::query()->updateOrCreate(
                ['title' => $area['title']],
                ['icon' => $area['icon'], 'is_active' => true]
            );
        });
    }

    private function seedUsers(Collection $serviceAreas): array
    {
        $admin = null;
        $psychologists = collect();
        $roomManagers = collect();
        $roomManagerApplicants = collect();
        $members = collect();

        foreach ($this->userBlueprints() as $index => $blueprint) {
            $slug = Str::slug($blueprint['username']);
            $isRoomManagerApplicant = (bool) ($blueprint['applied_room_manager'] ?? false);
            $isRoomManager = (bool) ($blueprint['is_room_manager_candidate'] ?? false);
            $profilePath = $this->makeDemoImage("profiles/{$slug}.png", $blueprint['name'], $blueprint['accent'], 720, 720);
            $identityPath = $this->makeDemoImage("identity/{$slug}.png", "ID {$blueprint['name']}", '#F4E0D2', 1280, 800);
            $roomDocPath = $this->makeDemoPdf("documents/{$slug}-room-manager.pdf", $blueprint['name'] . ' - Masa Yonetimi');

            $user = User::query()->create([
                'name' => $blueprint['name'],
                'username' => $blueprint['username'],
                'email' => $blueprint['email'],
                'email_verified_at' => now(),
                'password' => self::PASSWORD,
                'phone' => $blueprint['phone'],
                'gender' => $blueprint['gender'],
                'birth_date' => $blueprint['birth_date'],
                'city' => $blueprint['city'],
                'bio' => $blueprint['bio'],
                'profile_image' => 'storage/' . $profilePath,
                'identity_image' => 'storage/' . $identityPath,
                'role' => $blueprint['role'],
                'work_start' => $blueprint['work_start'] ?? 10,
                'work_end' => $blueprint['work_end'] ?? 18,
                'available_weekdays' => [1, 2, 3, 4, 5],
                'working_hours_schedule' => $blueprint['working_hours_schedule'] ?? [
                    'monday' => ['10:00', '18:00'],
                    'tuesday' => ['10:00', '18:00'],
                    'wednesday' => ['10:00', '18:00'],
                    'thursday' => ['10:00', '18:00'],
                    'friday' => ['10:00', '18:00'],
                ],
                'avatar_url' => null,
                'rating_count' => 0,
                'rating_avg' => 0,
                'is_private_account' => $blueprint['is_private_account'] ?? false,
                'can_create_room' => $blueprint['can_create_room'] ?? false,
                'is_room_manager_candidate' => $blueprint['is_room_manager_candidate'] ?? false,
                'applied_room_manager' => $blueprint['applied_room_manager'] ?? false,
                'title' => $blueprint['title'] ?? null,
                'session_price' => $blueprint['session_price'] ?? null,
                'experience_years' => $blueprint['experience_years'] ?? null,
                'iban' => 'TR' . str_pad((string) (100000000000000000000000 + $index), 26, '0', STR_PAD_LEFT),
                'iban_name' => $blueprint['name'],
                'iban_bank' => 'Duyona Demo Bank',
                'room_manager_document_path' => $isRoomManagerApplicant || $isRoomManager
                    ? $roomDocPath
                    : null,
                'room_manager_application_note' => $isRoomManagerApplicant || $isRoomManager
                    ? ['motivation' => 'Topluluk yonetimi ve guvenli alan moderasyonu konusunda deneyimliyim.']
                    : null,
                'room_manager_rejected_at' => null,
                'room_manager_rejection_reason' => null,
                'is_psychologist_approved' => $blueprint['is_psychologist_approved'] ?? false,
                'is_premium' => $blueprint['is_premium'] ?? false,
                'premium_until' => ($blueprint['is_premium'] ?? false) ? now()->addMonths(6) : null,
                'is_banned' => false,
                'is_suspended' => false,
            ]);

            if ($blueprint['role'] === 'admin') {
                $admin = $user;
            }

            if (!empty($blueprint['service_areas'])) {
                $areaIds = $serviceAreas
                    ->whereIn('title', $blueprint['service_areas'])
                    ->pluck('id')
                    ->all();
                $user->serviceAreas()->sync($areaIds);
            }

            $this->seedUserProfileRecords($user, $blueprint, $admin);

            if ($blueprint['role'] === 'psychologist') {
                $psychologists->push($user);
            } elseif ($isRoomManagerApplicant) {
                $roomManagerApplicants->push($user);
            } elseif ($isRoomManager) {
                $roomManagers->push($user);
            } elseif ($blueprint['role'] === 'user') {
                $members->push($user);
            }
        }

        return [
            'admin' => $admin,
            'psychologists' => $psychologists,
            'room_managers' => $roomManagers,
            'room_manager_applicants' => $roomManagerApplicants,
            'members' => $members,
            'all' => collect([$admin])->filter()->merge($psychologists)->merge($roomManagers)->merge($roomManagerApplicants)->merge($members),
        ];
    }

    private function seedUserProfileRecords(User $user, array $blueprint, ?User $admin): void
    {
        $adminId = $admin?->id;

        if (!empty($blueprint['educations'])) {
            foreach ($blueprint['educations'] as $index => $education) {
                $diplomaPath = $this->makeDemoPdf(
                    "documents/education-{$user->username}-{$index}.pdf",
                    $education['school'] . ' Diplomasi'
                );

                UserEducation::query()->create([
                    'user_id' => $user->id,
                    'school' => $education['school'],
                    'degree' => $education['degree'] ?? null,
                    'field' => $education['field'] ?? null,
                    'start_year' => $education['start_year'] ?? null,
                    'end_year' => $education['end_year'] ?? null,
                    'is_continue' => false,
                    'diploma_path' => $diplomaPath,
                    'is_approved' => true,
                    'approved_at' => now()->subDays(20),
                    'approved_by' => $adminId,
                ]);
            }
        }

        if (!empty($blueprint['certificates'])) {
            foreach ($blueprint['certificates'] as $index => $certificate) {
                $filePath = $this->makeDemoPdf(
                    "documents/certificate-{$user->username}-{$index}.pdf",
                    $certificate['title']
                );

                UserCertificate::query()->create([
                    'user_id' => $user->id,
                    'title' => $certificate['title'],
                    'organization' => $certificate['organization'] ?? 'Duyona Akademi',
                    'year' => (string) ($certificate['year'] ?? now()->year),
                    'file_path' => $filePath,
                    'is_approved' => true,
                    'approved_at' => now()->subDays(10),
                    'approved_by' => $adminId,
                ]);
            }
        }
    }

    private function seedFollowsAndCloseFriends(array $users): void
    {
        $psychologists = $users['psychologists']->values();
        $roomManagers = $users['room_managers']->values();
        $members = $users['members']->values();
        $allSocialUsers = $psychologists->merge($roomManagers)->merge($members);

        foreach ($members as $memberIndex => $member) {
            foreach ($psychologists as $psychIndex => $psychologist) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $member->id, 'followed_id' => $psychologist->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(15 - $psychIndex), 'updated_at' => now()->subDays(15 - $psychIndex)]
                );
            }

            $targetManager = $roomManagers[$memberIndex % max(1, $roomManagers->count())] ?? null;
            if ($targetManager) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $member->id, 'followed_id' => $targetManager->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(7), 'updated_at' => now()->subDays(7)]
                );
            }

            $nextMember = $members[($memberIndex + 1) % max(1, $members->count())] ?? null;
            if ($nextMember && $nextMember->id !== $member->id) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $member->id, 'followed_id' => $nextMember->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(6), 'updated_at' => now()->subDays(6)]
                );
            }

            $secondHopMember = $members[($memberIndex + 2) % max(1, $members->count())] ?? null;
            if ($secondHopMember && $secondHopMember->id !== $member->id) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $member->id, 'followed_id' => $secondHopMember->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(4), 'updated_at' => now()->subDays(4)]
                );
            }
        }

        $privateMember = $members->firstWhere('is_private_account', true);
        $secondMember = $members->skip(1)->first();
        if ($privateMember && $secondMember) {
            UserFollow::query()->updateOrCreate(
                ['follower_id' => $secondMember->id, 'followed_id' => $privateMember->id],
                ['status' => 'pending', 'created_at' => now()->subDays(2), 'updated_at' => now()->subDays(2)]
            );
        }

        $firstPsychologist = $psychologists->first();
        if ($privateMember && $firstPsychologist) {
            UserFollow::query()->updateOrCreate(
                ['follower_id' => $firstPsychologist->id, 'followed_id' => $privateMember->id],
                ['status' => 'accepted', 'created_at' => now()->subDays(8), 'updated_at' => now()->subDays(8)]
            );
        }

        $firstRoomManager = $roomManagers->first();
        if ($privateMember && $firstRoomManager) {
            UserFollow::query()->updateOrCreate(
                ['follower_id' => $firstRoomManager->id, 'followed_id' => $privateMember->id],
                ['status' => 'pending', 'created_at' => now()->subDay(), 'updated_at' => now()->subDay()]
            );
        }

        foreach ($roomManagers as $index => $roomManager) {
            $psychologist = $psychologists[$index % max(1, $psychologists->count())] ?? null;
            if ($psychologist) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $roomManager->id, 'followed_id' => $psychologist->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(9 - $index), 'updated_at' => now()->subDays(9 - $index)]
                );
            }
        }

        foreach ($psychologists as $index => $psychologist) {
            $peer = $psychologists[($index + 1) % max(1, $psychologists->count())] ?? null;
            if ($peer && $peer->id !== $psychologist->id) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $psychologist->id, 'followed_id' => $peer->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(10 - $index), 'updated_at' => now()->subDays(10 - $index)]
                );
            }
        }

        $closeFriendOwner = $members->first();
        if ($closeFriendOwner) {
            $closeFriendIds = $members->slice(1, 2)->merge($psychologists->take(1))->pluck('id');
            foreach ($closeFriendIds as $friendId) {
                CloseFriend::query()->updateOrCreate([
                    'user_id' => $closeFriendOwner->id,
                    'friend_id' => $friendId,
                ]);
            }
        }

        foreach ($allSocialUsers as $index => $user) {
            $target = $allSocialUsers[($index + 1) % max(1, $allSocialUsers->count())] ?? null;
            if ($target && $target->id !== $user->id) {
                UserFollow::query()->updateOrCreate(
                    ['follower_id' => $user->id, 'followed_id' => $target->id],
                    ['status' => 'accepted', 'created_at' => now()->subDays(5), 'updated_at' => now()->subDays(5)]
                );
            }
        }
    }

    private function seedSharedAssets(): array
    {
        return [
            'audio' => 'storage/' . $this->makeSilentWav('audio/demo-podcast.wav', 2),
            'post_images' => [
                'storage/' . $this->makeDemoImage('posts/grounding.png', 'Topraklanma', '#E9B39A', 1200, 1200),
                'storage/' . $this->makeDemoImage('posts/journal.png', 'Gunluk', '#D4A373', 1200, 1200),
                'storage/' . $this->makeDemoImage('posts/breathing.png', 'Nefes', '#A3B18A', 1200, 1200),
                'storage/' . $this->makeDemoImage('posts/book-note.png', 'Kitap Notu', '#A98467', 1200, 1600),
                'storage/' . $this->makeDemoImage('posts/community.png', 'Topluluk', '#6D597A', 1200, 1200),
            ],
            'story_images' => [
                'storage/' . $this->makeDemoImage('stories/story-1.png', 'Bugun', '#6C5CE7', 1080, 1920),
                'storage/' . $this->makeDemoImage('stories/story-2.png', 'Iyi Hisset', '#E46B31', 1080, 1920),
                'storage/' . $this->makeDemoImage('stories/story-3.png', 'Mola', '#2A9D8F', 1080, 1920),
            ],
        ];
    }

    private function seedPosts(array $users, array $assets): Collection
    {
        $posts = collect();
        $authors = $users['psychologists']->merge($users['room_managers'])->merge($users['members']);
        $images = $assets['post_images'];
        $audioPath = $assets['audio'];

        $templates = [
            ['type' => 'thought', 'title' => null, 'caption' => "Bugun yavaslamak da bir ilerleme bicimidir.\n\n#iyihisset #duyona #kendinezaman", 'tags' => ['tur:thought', 'iyilik-hali', 'iyihisset', 'duyona', 'kendinezaman']],
            ['type' => 'poem', 'title' => null, 'caption' => "[Şiir]\nIcindeki sese kulak ver,\nBazen en dogru yol sessizlikten gecer.\n\n#iyihisset #duyona #icses", 'tags' => ['tur:poem', 'şiir', 'iyihisset', 'duyona', 'icses']],
            ['type' => 'book', 'title' => 'Icindeki anlam duygusunu besle', 'caption' => "Zor zamanlarda bile anlam arayisi insanin elindeki en guclu kaynaktir.\nKaynak: Viktor Frankl\n\n#kitapnotu #duyona #iyihisset", 'tags' => ['tur:book', 'kitap', 'kitapnotu', 'duyona', 'iyihisset'], 'media' => [$images[3]]],
            ['type' => 'audio', 'title' => '3 dakikalik sakinlesme molasi', 'caption' => "Kisa bir nefes egzersizi kaydi. Hazir hissettiginde dinleyebilirsin.\n\n#nefesmolasi #iyihisset #duyona", 'tags' => ['tur:audio', 'ses', 'nefesmolasi', 'iyihisset', 'duyona'], 'music_path' => $audioPath, 'music_duration_seconds' => 123],
            ['type' => 'post', 'title' => null, 'caption' => "Bugunun mini rutini: nefes, su, yuruyus, not almak.\n\n#iyihisset #gunlukrutin #duyona", 'tags' => ['günlük', 'rutin', 'iyihisset', 'gunlukrutin', 'duyona'], 'media' => [$images[0], $images[1]]],
            ['type' => 'post', 'title' => null, 'caption' => "Topluluktan gelen en guzel sey: anlasildigini hissetmek.\n\n#duyona #topluluk #iyihisset", 'tags' => ['topluluk', 'duyona', 'iyihisset'], 'media' => [$images[4]]],
        ];

        foreach ($authors as $index => $author) {
            $templateA = $templates[$index % count($templates)];
            $templateB = $templates[($index + 2) % count($templates)];
            foreach ([$templateA, $templateB] as $offset => $template) {
                $post = Post::query()->create([
                    'user_id' => $author->id,
                    'caption' => $template['caption'],
                    'title' => $template['title'],
                    'tags' => $template['tags'],
                    'location' => $offset === 0 ? $author->city : 'Duyona Toplulugu',
                    'music_path' => $template['music_path'] ?? null,
                    'music_duration_seconds' => $template['music_duration_seconds'] ?? null,
                    'comments_closed' => false,
                    'hide_likes' => false,
                    'is_archived' => false,
                    'created_at' => now()->subDays($index + $offset)->subHours($offset + 1),
                    'updated_at' => now()->subDays($index + $offset)->subHours($offset + 1),
                ]);

                foreach (($template['media'] ?? []) as $mediaIndex => $path) {
                    PostMedia::query()->create([
                        'post_id' => $post->id,
                        'path' => $path,
                        'sort_order' => $mediaIndex,
                        'created_at' => $post->created_at,
                        'updated_at' => $post->created_at,
                    ]);
                }

                $posts->push($post);
            }
        }

        return $posts;
    }

    private function seedStories(array $users, array $assets): Collection
    {
        $stories = collect();
        $storyImages = $assets['story_images'];
        $authors = $users['psychologists']->merge($users['room_managers'])->merge($users['members']);
        $closeFriendOwnerId = $users['members']->first()?->id;

        foreach ($authors as $index => $author) {
            $isCloseFriends = $author->id === $closeFriendOwnerId;
            $story = Story::query()->create([
                'user_id' => $author->id,
                'media_path' => $storyImages[$index % count($storyImages)],
                'media_type' => 'image',
                'caption' => $isCloseFriends
                    ? "Bugunu daha yavas geciriyorum.\n\n" . rawurlencode('')
                    : 'Bugunden kucuk bir kesit.',
                'audience' => $isCloseFriends ? 'close_friends' : 'public',
                'visibility' => $isCloseFriends ? 'close_friends' : 'public',
                'privacy' => $isCloseFriends ? 'close_friends' : 'public',
                'close_friends_only' => $isCloseFriends,
                'created_at' => now()->subHours(2 + $index),
                'updated_at' => now()->subHours(2 + $index),
                'expires_at' => now()->addHours(24 - $index),
            ]);
            $stories->push($story);
        }

        return $stories;
    }

    private function cleanupRoomSeedData(): void
    {
        RoomJoinRequest::query()->delete();
        RoomReminder::query()->delete();
        RoomMessage::query()->delete();
        Room::query()->delete();
        RoomTag::query()->delete();
        RoomCategoryReminderPreference::query()->delete();
        RoomCategory::query()->delete();
    }

    private function seedRooms(array $users, array $assets): Collection
    {
        $categories = collect([
            'Kaygı ve Denge',
            'Gece Sohbetleri',
            'Kitap ve Anlam',
            'Günlük Mini Molalar',
            'İş ve Tükenmişlik',
            'İlişkiler ve Sınırlar',
            'Yas ve Kayıp',
            'Özgüven ve Cesaret',
            'Oz-Sefkat ve Kabul',
            'Aile ve Ebeveynlik',
            'Universite ve Sinav Kaygisi',
            'Dijital Yorgunluk',
            'Yalnizlik ve Bag Kurma',
            'Beden Algisi ve Ozen',
        ])->map(fn (string $title) => RoomCategory::query()->updateOrCreate(['title' => $title]));

        $hosts = $users['room_managers']->values();
        $covers = $assets['story_images'];
        $rooms = collect();

        $roomTemplates = [
            [
                'title' => 'Kaygı Anında Topraklanma',
                'description' => 'Nefes, beden farkındalığı ve küçük adımlarla sakinleşme pratiği.',
                'tags' => ['kaygi', 'nefes', 'topraklanma'],
                'category' => 'Kaygı ve Denge',
            ],
            [
                'title' => 'Panik Anında İlk 10 Dakika',
                'description' => 'Panik hissi geldiğinde elde tutabileceğin küçük teknikleri deneyimlediğimiz oda.',
                'tags' => ['panik', 'nefes', 'destek'],
                'category' => 'Kaygı ve Denge',
            ],
            [
                'title' => 'Kaygiyi Yumusatma Check-in',
                'description' => 'Günü kaygıyla geçirenler için kısa check-in ve güvenli paylaşım alanı.',
                'tags' => ['kaygi', 'check-in', 'guven'],
                'category' => 'Kaygı ve Denge',
            ],
            [
                'title' => 'Uyumadan Önce Yavaşlama Alanı',
                'description' => 'Gece gelen yoğun düşünceleri birlikte yumuşatmak için güvenli bir oda.',
                'tags' => ['gece', 'uyku', 'sakinlik'],
                'category' => 'Gece Sohbetleri',
            ],
            [
                'title' => 'Gece Fazla Düşünenler Kulübü',
                'description' => 'Uyku öncesi zihin hızlandığında birlikte yavaşlamak için canlı bir oda.',
                'tags' => ['gece', 'uyku', 'zihin'],
                'category' => 'Gece Sohbetleri',
            ],
            [
                'title' => 'Geceye Hafifleme Ritüeli',
                'description' => 'Günü kapatmadan önce duyguları bırakmak isteyenler için sakin bir oda.',
                'tags' => ['gece', 'rituel', 'hafifleme'],
                'category' => 'Gece Sohbetleri',
            ],
            [
                'title' => 'Kitaplardan Güç Aldıklarımız',
                'description' => 'Altını çizdiğimiz cümleleri ve bizde bıraktığı duyguyu paylaşıyoruz.',
                'tags' => ['kitap', 'alinti', 'anlam'],
                'category' => 'Kitap ve Anlam',
            ],
            [
                'title' => 'Bir Cümle Bir Duygu',
                'description' => 'Bize iyi gelen kitap cümleleri üzerinden duygusal bir topluluk sohbeti.',
                'tags' => ['kitap', 'duygu', 'paylasim'],
                'category' => 'Kitap ve Anlam',
            ],
            [
                'title' => '5 Dakikalık İyi His Mola Odası',
                'description' => 'Günün içinde kısa ama etkili bir duygusal toparlanma alanı.',
                'tags' => ['mola', 'iyi-his', 'rutin'],
                'category' => 'Günlük Mini Molalar',
            ],
            [
                'title' => 'Sabah Enerjisini Toplama Alanı',
                'description' => 'Güne dağınık başlayanlar için kısa bir toparlanma ve niyet belirleme odası.',
                'tags' => ['sabah', 'niyet', 'enerji'],
                'category' => 'Günlük Mini Molalar',
            ],
            [
                'title' => 'Öğle Arası Duygu Mola Noktası',
                'description' => 'Günün ortasında durup kendine dönmek isteyenler için kısa bir alan.',
                'tags' => ['ogle', 'mola', 'duygu'],
                'category' => 'Günlük Mini Molalar',
            ],
            [
                'title' => 'İş Hayatında Tükenmişlik Check-in',
                'description' => 'İş yükü, baskı ve tükenmişlik hissini birlikte anlamlandırdığımız güvenli oda.',
                'tags' => ['is', 'tukenmislik', 'denge'],
                'category' => 'İş ve Tükenmişlik',
            ],
            [
                'title' => 'Toplantıdan Sonra Toparlanma',
                'description' => 'Yoğun iş günlerinden sonra zihni toplamaya yönelik destek odası.',
                'tags' => ['is', 'toplanti', 'toparlanma'],
                'category' => 'İş ve Tükenmişlik',
            ],
            [
                'title' => 'Sınır Koymakta Zorlananlar',
                'description' => 'Hayır demek, suçluluk ve ilişkilerde denge üzerine samimi bir sohbet.',
                'tags' => ['sinir', 'iliski', 'ozdeger'],
                'category' => 'İlişkiler ve Sınırlar',
            ],
            [
                'title' => 'İlişkilerde Güven ve Yakınlık',
                'description' => 'Yakınlaşma korkusu, güven ve bağ kurma üzerine açık bir topluluk oturumu.',
                'tags' => ['guven', 'yakinlik', 'iliski'],
                'category' => 'İlişkiler ve Sınırlar',
            ],
            [
                'title' => 'Aile İçi Sınır Koyma Alanı',
                'description' => 'Aile ilişkilerinde kendi alanını korumaya çalışanlar için destek odası.',
                'tags' => ['aile', 'sinir', 'denge'],
                'category' => 'İlişkiler ve Sınırlar',
            ],
            [
                'title' => 'Yas Sürecinde Birlikte Kalmak',
                'description' => 'Kayıp yaşayanların duygusunu yumuşak bir topluluk eşliğinde paylaşabildiği alan.',
                'tags' => ['yas', 'kayip', 'destek'],
                'category' => 'Yas ve Kayıp',
            ],
            [
                'title' => 'Anıları Taşımak',
                'description' => 'Kaybettiklerimizin izini güvenli bir toplulukta anmak için bir araya geliyoruz.',
                'tags' => ['anilar', 'yas', 'paylasim'],
                'category' => 'Yas ve Kayıp',
            ],
            [
                'title' => 'Küçük Adımlarla Özgüven Toplamak',
                'description' => 'Kendini geri planda hissedenler için cesaret kasını birlikte güçlendirme odası.',
                'tags' => ['ozguven', 'cesaret', 'adim'],
                'category' => 'Özgüven ve Cesaret',
            ],
            [
                'title' => 'Konuşmaya Cesaret Et',
                'description' => 'Kendini ifade ederken zorlananlar için güvenli ve teşvik edici bir alan.',
                'tags' => ['ifade', 'cesaret', 'ses'],
                'category' => 'Özgüven ve Cesaret',
            ],
            [
                'title' => 'Kendine Nazik Davranma Odası',
                'description' => 'İç sesi çok sertleşenler için öz-şefkat pratiklerini paylaşıyoruz.',
                'tags' => ['oz-sefkat', 'ic-ses', 'kabul'],
                'category' => 'Oz-Sefkat ve Kabul',
            ],
            [
                'title' => 'Yorulduğunda Kendini Tutmak',
                'description' => 'Zor günlerde kendine daha yumuşak davranmanın yollarını arıyoruz.',
                'tags' => ['sefkat', 'zor-gun', 'destek'],
                'category' => 'Oz-Sefkat ve Kabul',
            ],
            [
                'title' => 'Ebeveynler İçin Duygu Alanı',
                'description' => 'Çocuğu olanların yorgunluk, suçluluk ve denge duygusunu paylaşabildiği oda.',
                'tags' => ['ebeveyn', 'aile', 'denge'],
                'category' => 'Aile ve Ebeveynlik',
            ],
            [
                'title' => 'Sınav Öncesi Birlikte Sakinleş',
                'description' => 'Üniversite ve sınav sürecinde kaygıyı azaltmak için güvenli bir topluluk.',
                'tags' => ['sinav', 'universite', 'kaygi'],
                'category' => 'Universite ve Sinav Kaygisi',
            ],
            [
                'title' => 'Ekran Yorgunluğunu Bırak',
                'description' => 'Dijital kalabalıktan yorulanlar için daha yavaş ve sade bir buluşma odası.',
                'tags' => ['ekran', 'dijital', 'yorgunluk'],
                'category' => 'Dijital Yorgunluk',
            ],
            [
                'title' => 'Yalnız Hissettiğinde Uğra',
                'description' => 'Sadece bir ses duymaya ihtiyaç duyduğunda açılan sıcak bir topluluk alanı.',
                'tags' => ['yalnizlik', 'bag', 'topluluk'],
                'category' => 'Yalnizlik ve Bag Kurma',
            ],
            [
                'title' => 'Bedenine Nazikçe Yaklaş',
                'description' => 'Beden algısı ve öz bakım üzerine yargısız bir paylaşım odası.',
                'tags' => ['beden', 'oz-bakim', 'kabul'],
                'category' => 'Beden Algisi ve Ozen',
            ],
        ];

        collect($roomTemplates)
            ->groupBy('category')
            ->each(function (Collection $templates, string $categoryTitle) use ($categories) {
                $category = $categories->firstWhere('title', $categoryTitle);
                if (!$category) {
                    return;
                }

                $templates
                    ->pluck('tags')
                    ->flatten()
                    ->unique()
                    ->each(function (string $tagTitle) use ($category) {
                        RoomTag::query()->updateOrCreate(
                            ['title' => Str::of($tagTitle)->replace('-', ' ')->title()->value(), 'category_id' => $category->id],
                            []
                        );
                    });
            });

        foreach ($roomTemplates as $index => $template) {
            $host = $hosts[$index % max(1, $hosts->count())] ?? null;
            if (!$host) {
                continue;
            }
            $category = $categories->firstWhere('title', $template['category']);
            $isScheduled = $index % 3 !== 0;
            $scheduledAt = now()->addDays(($index % 6) + 1)->setTime(20 + ($index % 2), ($index % 3) * 10);
            $capacity = [15, 18, 24, 30, 40, 60][$index % 6];
            $room = Room::query()->create([
                'room_id' => 'demo-room-' . Str::lower(Str::random(10)),
                'room_title' => $template['title'],
                'description' => $template['description'],
                'category_id' => $category?->id,
                'user_id' => $host->id,
                'tags' => $template['tags'],
                'max_participants' => $capacity,
                'room_cover' => $covers[$index % count($covers)],
                'allow_anonymous' => true,
                'room_mode' => $isScheduled ? 'scheduled' : 'now',
                'scheduled_at' => $isScheduled ? $scheduledAt : null,
                'host_reminder_sent_at' => null,
                'join_window_opened_at' => $isScheduled ? $scheduledAt->copy()->subMinutes(15) : now()->subMinutes(20 + ($index * 4)),
                'is_ended' => false,
                'allow_mic' => true,
                'allow_questions' => true,
                'allow_donation' => $host->role === 'psychologist',
                'owner_left_at' => null,
                'ended_reason' => null,
                'created_at' => now()->subDays(($index % 5) + 1)->subHours($index),
                'updated_at' => now()->subDays(($index % 5) + 1)->subHours($index),
            ]);

            $messageAuthors = $users['members']
                ->slice($index % max(1, $users['members']->count()), 6)
                ->merge($users['members']->take(max(0, 6 - $users['members']->slice($index % max(1, $users['members']->count()), 6)->count())))
                ->merge(collect([$host]))
                ->unique('id')
                ->values();
            foreach ($messageAuthors as $msgIndex => $author) {
                RoomMessage::query()->create([
                    'room_id' => $room->id,
                    'user_id' => $author->id,
                    'message' => $this->roomMessages()[($index + $msgIndex) % count($this->roomMessages())],
                    'is_moderator' => (int) $author->id === (int) $host->id,
                    'created_at' => ($isScheduled ? $scheduledAt->copy()->subHours(12) : now()->subHours(8))->addMinutes($msgIndex * 7),
                    'updated_at' => ($isScheduled ? $scheduledAt->copy()->subHours(12) : now()->subHours(8))->addMinutes($msgIndex * 7),
                ]);
            }

            $rooms->push($room);
        }

        return $rooms;
    }

    private function seedPostEngagement(array $users, Collection $posts): void
    {
        $allUsers = $users['all']->values();

        foreach ($posts->values() as $index => $post) {
            $likers = $allUsers
                ->reject(fn (User $user) => $user->id === $post->user_id)
                ->slice($index % max(1, $allUsers->count() - 1), 4)
                ->values();

            foreach ($likers as $liker) {
                PostLike::query()->firstOrCreate([
                    'post_id' => $post->id,
                    'user_id' => $liker->id,
                ]);
            }

            $saver = $likers->first();
            if ($saver) {
                PostSave::query()->firstOrCreate([
                    'post_id' => $post->id,
                    'user_id' => $saver->id,
                ]);
            }

            $commenterA = $likers->get(1);
            $commenterB = $likers->get(2);
            $commenterC = $likers->get(3) ?? $allUsers->first(fn (User $user) => $user->id !== $post->user_id);

            if ($commenterA) {
                $comment = PostComment::query()->create([
                    'post_id' => $post->id,
                    'user_id' => $commenterA->id,
                    'parent_id' => null,
                    'body' => $this->commentBodies()[$index % count($this->commentBodies())],
                    'created_at' => now()->subDays(1)->addMinutes($index),
                    'updated_at' => now()->subDays(1)->addMinutes($index),
                ]);

                PostCommentLike::query()->firstOrCreate([
                    'post_comment_id' => $comment->id,
                    'user_id' => $commenterA->id,
                ]);

                if ($commenterB) {
                    $reply = PostComment::query()->create([
                        'post_id' => $post->id,
                        'user_id' => $commenterB->id,
                        'parent_id' => $comment->id,
                        'body' => $this->replyBodies()[$index % count($this->replyBodies())],
                        'created_at' => now()->subDays(1)->addMinutes($index + 5),
                        'updated_at' => now()->subDays(1)->addMinutes($index + 5),
                    ]);

                    PostCommentLike::query()->firstOrCreate([
                        'post_comment_id' => $reply->id,
                        'user_id' => $commenterA->id,
                    ]);
                }

                if ($commenterC) {
                    $extraComment = PostComment::query()->create([
                        'post_id' => $post->id,
                        'user_id' => $commenterC->id,
                        'parent_id' => null,
                        'body' => $this->extraCommentBodies()[$index % count($this->extraCommentBodies())],
                        'created_at' => now()->subHours(12)->addMinutes($index + 7),
                        'updated_at' => now()->subHours(12)->addMinutes($index + 7),
                    ]);

                    PostCommentLike::query()->firstOrCreate([
                        'post_comment_id' => $extraComment->id,
                        'user_id' => $commenterB?->id ?? $commenterA->id,
                    ]);
                }
            }
        }
    }

    private function seedStoryViews(array $users, Collection $stories): void
    {
        $allUsers = $users['all']->values();
        $closeFriendOwner = $users['members']->first();
        $closeFriendIds = $closeFriendOwner
            ? CloseFriend::query()->where('user_id', $closeFriendOwner->id)->pluck('friend_id')
            : collect();

        foreach ($stories->values() as $index => $story) {
            $viewerPool = $allUsers->reject(fn (User $user) => $user->id === $story->user_id);

            if ((bool) $story->close_friends_only) {
                $viewerPool = $viewerPool->whereIn('id', $closeFriendIds);
            }

            foreach ($viewerPool->take(4) as $offset => $viewer) {
                StoryView::query()->firstOrCreate(
                    ['story_id' => $story->id, 'user_id' => $viewer->id],
                    [
                        'viewed_at' => now()->subHours($index + $offset + 1),
                        'created_at' => now()->subHours($index + $offset + 1),
                        'updated_at' => now()->subHours($index + $offset + 1),
                    ]
                );
            }
        }
    }

    private function seedAppointmentsAndRatings(array $users): void
    {
        $psychologists = $users['psychologists']->values();
        $members = $users['members']->values();

        foreach ($psychologists as $index => $psychologist) {
            $clientA = $members[$index % max(1, $members->count())] ?? null;
            $clientB = $members[($index + 1) % max(1, $members->count())] ?? null;

            foreach ([$clientA, $clientB] as $innerIndex => $client) {
                if (!$client) {
                    continue;
                }

                Appointment::query()->create([
                    'user_id' => $psychologist->id,
                    'client_user_id' => $client->id,
                    'appointment_type' => 1,
                    'appointment_username' => $client->username,
                    'date' => now()->subDays(14 - $innerIndex - $index)->toDateString(),
                    'start_time' => $innerIndex === 0 ? '11:00' : '15:30',
                    'appointment_time' => 50,
                    'note' => 'Demo gorusmesi: duygu duzenleme ve rutin planlamasi.',
                    'status' => 'completed',
                    'completed_by_psychologist_at' => now()->subDays(10 - $innerIndex),
                    'completed_by_client_at' => now()->subDays(10 - $innerIndex),
                    'completed_by_client_confirmed_at' => now()->subDays(10 - $innerIndex),
                    'completion_requested_at' => now()->subDays(10 - $innerIndex)->subHour(),
                    'rating' => 4 + (($index + $innerIndex) % 2),
                    'rating_tags' => ['anlayisli', 'guven-verici', 'faydali-yonlendirme'],
                    'rating_note' => 'Kendimi guvende hissettigim ve net ciktigim bir seanstı.',
                    'rating_anonymous' => false,
                    'created_at' => now()->subDays(14 - $innerIndex - $index),
                    'updated_at' => now()->subDays(9 - $innerIndex),
                ]);
            }

            $upcomingClient = $members[($index + 2) % max(1, $members->count())] ?? null;
            if ($upcomingClient) {
                Appointment::query()->create([
                    'user_id' => $psychologist->id,
                    'client_user_id' => $upcomingClient->id,
                    'appointment_type' => 1,
                    'appointment_username' => $upcomingClient->username,
                    'date' => now()->addDays($index + 1)->toDateString(),
                    'start_time' => '13:00',
                    'appointment_time' => 50,
                    'note' => 'Takip seansi.',
                    'status' => 'confirmed',
                    'created_at' => now()->subDay(),
                    'updated_at' => now()->subDay(),
                ]);
            }
        }
    }

    private function seedDirectMessages(array $users): void
    {
        $pairs = [
            [$users['members']->get(0), $users['psychologists']->get(0)],
            [$users['members']->get(1), $users['room_managers']->get(0)],
            [$users['members']->get(2), $users['members']->get(3)],
        ];

        foreach ($pairs as $index => [$userA, $userB]) {
            if (!$userA || !$userB) {
                continue;
            }

            $conversation = DirectConversation::query()->create([
                'created_by_user_id' => $userA->id,
                'is_request' => $index === 1,
                'created_at' => now()->subDays(3 - $index),
                'updated_at' => now()->subDays(3 - $index),
            ]);

            DB::table('direct_conversation_participants')->insert([
                [
                    'conversation_id' => $conversation->id,
                    'user_id' => $userA->id,
                    'last_read_at' => now(),
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
                [
                    'conversation_id' => $conversation->id,
                    'user_id' => $userB->id,
                    'last_read_at' => now()->subMinutes(8),
                    'created_at' => now(),
                    'updated_at' => now(),
                ],
            ]);

            $messages = [
                [$userA, 'Bugün biraz sıkışmış hissettim, kısa bir check-in yapmak istedim.'],
                [$userB, 'Buradayım, istersen önce bedende neler olduğuna birlikte bakalım.'],
                [$userA, 'Kalbim hızlı ve zihnim çok dağınık.'],
                [$userB, 'Tamam, üç derin nefes ve bulunduğun odada gördüğün 5 şeyi sayalım.'],
            ];

            foreach ($messages as $messageIndex => [$author, $body]) {
                DirectMessage::query()->create([
                    'conversation_id' => $conversation->id,
                    'user_id' => $author->id,
                    'message' => $body,
                    'created_at' => now()->subHours(16 - ($index * 2) - $messageIndex),
                    'updated_at' => now()->subHours(16 - ($index * 2) - $messageIndex),
                ]);
            }
        }
    }

    private function seedComplaintsAndOffers(array $users): void
    {
        $members = $users['members']->values();
        $psychologists = $users['psychologists']->values();
        $complaintTemplates = [
            [
                'title' => 'Geceleri artan kaygı için destek arıyorum',
                'description' => 'Uyumadan önce düşünceler yoğunlaşıyor, daha düzenli bir destek planı arıyorum.',
                'budget' => 1800,
            ],
            [
                'title' => 'İlişki sonrası toparlanma sürecinde yönlendirme',
                'description' => 'Sınır koyma ve öz-değer tarafında profesyonel destek almak istiyorum.',
                'budget' => 1600,
            ],
        ];

        foreach ($complaintTemplates as $index => $template) {
            $member = $members[$index % max(1, $members->count())] ?? null;
            if (!$member) {
                continue;
            }

            $complaint = Complaint::query()->create([
                'user_id' => $member->id,
                'title' => $template['title'],
                'description' => $template['description'],
                'budget' => $template['budget'],
                'status' => 'open',
                'created_at' => now()->subDays(4 - $index),
                'updated_at' => now()->subDays(4 - $index),
            ]);

            $offers = collect();
            foreach ($psychologists->take(2) as $offerIndex => $psychologist) {
                $offers->push(ComplaintOffer::query()->create([
                    'complaint_id' => $complaint->id,
                    'psychologist_id' => $psychologist->id,
                    'price' => $template['budget'] - (100 * $offerIndex),
                    'message' => $offerIndex === 0
                        ? 'Süreci birlikte sakin ve yapılandırılmış şekilde ele alabiliriz.'
                        : 'İhtiyacına uygun haftalık takip ve mini egzersiz planı önerebilirim.',
                    'status' => $offerIndex === 0 ? 'accepted' : 'pending',
                    'created_at' => now()->subDays(3 - $offerIndex),
                    'updated_at' => now()->subDays(3 - $offerIndex),
                ]));
            }

            $accepted = $offers->first();
            if ($accepted) {
                $complaint->update([
                    'accepted_offer_id' => $accepted->id,
                    'status' => 'accepted',
                ]);
            }
        }
    }

    private function seedNotifications(array $users, Collection $posts, Collection $stories, Collection $rooms): void
    {
        $members = $users['members']->values();
        $psychologists = $users['psychologists']->values();
        $roomManagers = $users['room_managers']->values();

        $post = $posts->first();
        $story = $stories->first();
        $room = $rooms->first();
        $member = $members->first();
        $psychologist = $psychologists->first();
        $roomManager = $roomManagers->first();
        $pendingFollow = UserFollow::query()->where('status', 'pending')->latest('id')->first();
        $acceptedFollow = UserFollow::query()
            ->where('status', 'accepted')
            ->whereIn('follower_id', $members->pluck('id'))
            ->whereIn('followed_id', $psychologists->pluck('id'))
            ->latest('id')
            ->first();

        if ($member && $psychologist && $post) {
            UserNotification::query()->create([
                'user_id' => $member->id,
                'title' => $psychologist->name . ' gönderini beğendi',
                'body' => 'Düşünce paylaşımına yeni bir beğeni geldi.',
                'data' => [
                    'type' => 'post_like',
                    'post_id' => $post->id,
                    'actor_id' => $psychologist->id,
                    'actor_name' => $psychologist->name,
                    'actor_profile_image' => $psychologist->profile_image,
                ],
                'is_read' => false,
                'created_at' => now()->subHours(5),
                'updated_at' => now()->subHours(5),
            ]);
        }

        if ($member && $room) {
            UserNotification::query()->create([
                'user_id' => $member->id,
                'title' => 'Takip ettiğin oda başlamak üzere',
                'body' => $room->room_title . ' odası için hatırlatma zamanı.',
                'data' => [
                    'type' => 'room_followed_scheduled',
                    'room_id' => $room->id,
                    'room_title' => $room->room_title,
                ],
                'is_read' => false,
                'created_at' => now()->subHours(2),
                'updated_at' => now()->subHours(2),
            ]);
        }

        if ($pendingFollow) {
            $pendingFollower = $users['all']->firstWhere('id', $pendingFollow->follower_id);
            $pendingTarget = $users['all']->firstWhere('id', $pendingFollow->followed_id);

            UserNotification::query()->create([
                'user_id' => $pendingFollow->followed_id,
                'title' => ($pendingFollower?->name ?? 'Bir kullanıcı') . ' sana takip isteği gönderdi',
                'body' => 'Profiline yeni bir takip isteği geldi.',
                'data' => [
                    'type' => 'follow_request',
                    'actor_id' => $pendingFollower?->id,
                    'actor_name' => $pendingFollower?->name,
                    'actor_profile_image' => $pendingFollower?->profile_image,
                    'follow_id' => $pendingFollow->id,
                ],
                'is_read' => false,
                'created_at' => now()->subHours(9),
                'updated_at' => now()->subHours(9),
            ]);

            if ($pendingTarget) {
                UserNotification::query()->create([
                    'user_id' => $pendingFollower?->id,
                    'title' => ($pendingTarget->name ?? 'Bir kullanıcı') . ' profilini görmeye başladı',
                    'body' => 'Takip isteğin incelenmek üzere bekliyor.',
                    'data' => [
                        'type' => 'follow_request_sent',
                        'followed_id' => $pendingTarget->id,
                        'followed_name' => $pendingTarget->name,
                        'follow_id' => $pendingFollow->id,
                    ],
                    'is_read' => true,
                    'created_at' => now()->subHours(8),
                    'updated_at' => now()->subHours(8),
                ]);
            }
        }

        if ($acceptedFollow) {
            $acceptedTarget = $users['all']->firstWhere('id', $acceptedFollow->followed_id);
            UserNotification::query()->create([
                'user_id' => $acceptedFollow->follower_id,
                'title' => ($acceptedTarget?->name ?? 'Bir kullanıcı') . ' takibini kabul etti',
                'body' => 'Artık paylaşımlarını takip akışında görebilirsin.',
                'data' => [
                    'type' => 'follow_request_accepted',
                    'followed_id' => $acceptedTarget?->id,
                    'followed_name' => $acceptedTarget?->name,
                    'follow_id' => $acceptedFollow->id,
                ],
                'is_read' => false,
                'created_at' => now()->subHours(7),
                'updated_at' => now()->subHours(7),
            ]);
        }

        if ($roomManager && $story) {
            UserNotification::query()->create([
                'user_id' => $roomManager->id,
                'title' => 'Story görüntülendi',
                'body' => 'Paylaştığın story yeni görüntülenmeler aldı.',
                'data' => [
                    'type' => 'story_view',
                    'story_id' => $story->id,
                ],
                'is_read' => true,
                'created_at' => now()->subHours(12),
                'updated_at' => now()->subHours(12),
            ]);
        }
    }

    private function refreshPsychologistRatings(Collection $psychologists): void
    {
        foreach ($psychologists as $psychologist) {
            $ratings = Appointment::query()
                ->where('user_id', $psychologist->id)
                ->whereNotNull('rating')
                ->pluck('rating');

            $psychologist->forceFill([
                'rating_count' => $ratings->count(),
                'rating_avg' => $ratings->count() ? round($ratings->avg(), 1) : 0,
            ])->save();
        }
    }

    private function userBlueprints(): array
    {
        return [
            [
                'name' => 'Duyona Admin',
                'username' => 'duyonaadmin',
                'email' => 'admin@' . self::EMAIL_DOMAIN,
                'phone' => '5551000001',
                'gender' => 'female',
                'birth_date' => '1988-04-12',
                'city' => 'Istanbul',
                'role' => 'admin',
                'accent' => '#3D405B',
                'bio' => 'Platform operasyonlari ve topluluk deneyiminden sorumlu demo yonetici hesabi.',
                'is_premium' => true,
            ],
            [
                'name' => 'Uzm. Klinik Psk. Deniz Yildirim',
                'username' => 'denizyildirim',
                'email' => 'psikolog@' . self::EMAIL_DOMAIN,
                'phone' => '5551000002',
                'gender' => 'female',
                'birth_date' => '1991-02-18',
                'city' => 'Istanbul',
                'role' => 'psychologist',
                'accent' => '#D97D54',
                'bio' => 'Anksiyete, panik atak ve duygu duzenleme alaninda calisan klinik psikolog.',
                'title' => 'Klinik Psikolog',
                'experience_years' => 8,
                'session_price' => 1750,
                'is_psychologist_approved' => true,
                'can_create_room' => true,
                'service_areas' => ['Anksiyete', 'Panik Atak', 'Uyku Problemleri'],
                'educations' => [
                    ['school' => 'Bogazici Universitesi', 'degree' => 'Lisans', 'field' => 'Psikoloji', 'start_year' => '2009', 'end_year' => '2013'],
                    ['school' => 'Istanbul Universitesi', 'degree' => 'Yuksek Lisans', 'field' => 'Klinik Psikoloji', 'start_year' => '2014', 'end_year' => '2016'],
                ],
                'certificates' => [
                    ['title' => 'BDT Uygulayici Egitimi', 'organization' => 'Turk Psikologlar Dernegi', 'year' => '2021'],
                    ['title' => 'EMDR Giris Sertifikasi', 'organization' => 'EMDR Turkiye', 'year' => '2023'],
                ],
            ],
            [
                'name' => 'Psk. Emre Koc',
                'username' => 'emrekoc',
                'email' => 'emre@' . self::EMAIL_DOMAIN,
                'phone' => '5551000003',
                'gender' => 'male',
                'birth_date' => '1989-09-04',
                'city' => 'Ankara',
                'role' => 'psychologist',
                'accent' => '#6A994E',
                'bio' => 'Iliski sorunlari ve ozguven uzerine calisan psikolojik danisman.',
                'title' => 'Psikolojik Danisman',
                'experience_years' => 6,
                'session_price' => 1500,
                'is_psychologist_approved' => true,
                'can_create_room' => true,
                'service_areas' => ['İlişki Sorunları', 'Özgüven', 'Öfke Yönetimi'],
                'educations' => [
                    ['school' => 'Hacettepe Universitesi', 'degree' => 'Lisans', 'field' => 'Psikolojik Danismanlik', 'start_year' => '2008', 'end_year' => '2012'],
                ],
                'certificates' => [
                    ['title' => 'Cift Terapisi Atolyesi', 'organization' => 'Aile Danismanlari Dernegi', 'year' => '2022'],
                ],
            ],
            [
                'name' => 'Uzm. Psk. Selin Acar',
                'username' => 'selinacar',
                'email' => 'selin@' . self::EMAIL_DOMAIN,
                'phone' => '5551000004',
                'gender' => 'female',
                'birth_date' => '1993-11-23',
                'city' => 'Izmir',
                'role' => 'psychologist',
                'accent' => '#7B6D8D',
                'bio' => 'Ergen psikolojisi ve okul uyumu alanlarinda calisiyorum.',
                'title' => 'Uzman Psikolog',
                'experience_years' => 5,
                'session_price' => 1450,
                'is_psychologist_approved' => true,
                'can_create_room' => true,
                'service_areas' => ['Ergen Psikolojisi', 'Özgüven', 'Çocuk Psikolojisi'],
                'educations' => [
                    ['school' => 'Ege Universitesi', 'degree' => 'Lisans', 'field' => 'Psikoloji', 'start_year' => '2011', 'end_year' => '2015'],
                ],
                'certificates' => [
                    ['title' => 'Ergenlerle Motivasyonel Goruşme', 'organization' => 'Duyona Akademi', 'year' => '2024'],
                ],
            ],
            [
                'name' => 'Psk. Mert Kara',
                'username' => 'mertkara',
                'email' => 'mert@' . self::EMAIL_DOMAIN,
                'phone' => '5551000005',
                'gender' => 'male',
                'birth_date' => '1987-06-17',
                'city' => 'Bursa',
                'role' => 'psychologist',
                'accent' => '#355070',
                'bio' => 'Travma, yas ve stres yonetimi odakli bireysel gorusmeler yapiyorum.',
                'title' => 'Psikolog',
                'experience_years' => 10,
                'session_price' => 1900,
                'is_psychologist_approved' => true,
                'can_create_room' => true,
                'service_areas' => ['Travma', 'Depresyon', 'Anksiyete'],
                'educations' => [
                    ['school' => 'Uludag Universitesi', 'degree' => 'Lisans', 'field' => 'Psikoloji', 'start_year' => '2006', 'end_year' => '2010'],
                ],
                'certificates' => [
                    ['title' => 'Travma Sonrasi Destek Programi', 'organization' => 'PsikoBirlik', 'year' => '2020'],
                ],
            ],
            [
                'name' => 'Ayca Toprak',
                'username' => 'aycatoprak',
                'email' => 'ayca@' . self::EMAIL_DOMAIN,
                'phone' => '5551000006',
                'gender' => 'female',
                'birth_date' => '1994-01-09',
                'city' => 'Eskisehir',
                'role' => 'user',
                'accent' => '#B56576',
                'bio' => 'Topluluk odalarinda moderasyon yapan ve yaratıcı paylasimlari seven masa yoneticisi.',
                'is_room_manager_candidate' => true,
                'can_create_room' => true,
                'is_premium' => true,
                'certificates' => [
                    ['title' => 'Topluluk Moderasyonu', 'organization' => 'Duyona Akademi', 'year' => '2025'],
                ],
            ],
            [
                'name' => 'Burak Cetin',
                'username' => 'burakcetin',
                'email' => 'burak@' . self::EMAIL_DOMAIN,
                'phone' => '5551000007',
                'gender' => 'male',
                'birth_date' => '1992-08-30',
                'city' => 'Antalya',
                'role' => 'user',
                'accent' => '#457B9D',
                'bio' => 'Canli odalar ve farkindalik sohbetlerinde aktif masa yoneticisi.',
                'is_room_manager_candidate' => true,
                'can_create_room' => true,
                'certificates' => [
                    ['title' => 'Guvenli Alan Moderasyonu', 'organization' => 'Duyona Akademi', 'year' => '2025'],
                ],
            ],
            [
                'name' => 'Ece Gun',
                'username' => 'ecegun',
                'email' => 'ece@' . self::EMAIL_DOMAIN,
                'phone' => '5551000008',
                'gender' => 'female',
                'birth_date' => '1998-03-12',
                'city' => 'Istanbul',
                'role' => 'user',
                'accent' => '#8D6A9F',
                'bio' => 'Masa yoneticisi olmak icin basvurmus, topluluk icinde aktif bir uye.',
                'applied_room_manager' => true,
                'certificates' => [
                    ['title' => 'Topluluk Kurallari Egitimi', 'organization' => 'Duyona', 'year' => '2025'],
                ],
            ],
            [
                'name' => 'Zeynep Arin',
                'username' => 'zeyneparin',
                'email' => 'zeynep@' . self::EMAIL_DOMAIN,
                'phone' => '5551000009',
                'gender' => 'female',
                'birth_date' => '1997-05-19',
                'city' => 'Istanbul',
                'role' => 'user',
                'accent' => '#F28482',
                'bio' => 'Gundelik notlar, kitap alintilari ve sesli paylasimlarla aktif bir uye.',
                'is_premium' => true,
                'is_private_account' => false,
            ],
            [
                'name' => 'Kerem Bulut',
                'username' => 'kerembulut',
                'email' => 'kerem@' . self::EMAIL_DOMAIN,
                'phone' => '5551000010',
                'gender' => 'male',
                'birth_date' => '1995-12-02',
                'city' => 'Ankara',
                'role' => 'user',
                'accent' => '#84A59D',
                'bio' => 'Sesli dusunce kayitlari ve topluluk etkileşimini seven bir uye.',
                'is_private_account' => true,
            ],
            [
                'name' => 'Melis Soylu',
                'username' => 'melissoylu',
                'email' => 'melis@' . self::EMAIL_DOMAIN,
                'phone' => '5551000011',
                'gender' => 'female',
                'birth_date' => '1996-07-15',
                'city' => 'Izmir',
                'role' => 'user',
                'accent' => '#E09F3E',
                'bio' => 'Kitap notlari, siirler ve kisa hikayeler paylasan uye.',
            ],
            [
                'name' => 'Can Efe',
                'username' => 'canefe',
                'email' => 'can@' . self::EMAIL_DOMAIN,
                'phone' => '5551000012',
                'gender' => 'male',
                'birth_date' => '1999-10-07',
                'city' => 'Bursa',
                'role' => 'user',
                'accent' => '#2A9D8F',
                'bio' => 'Topluluk odalarina katilan, yorum yapan ve terapistlerle etkileşimde olan uye.',
            ],
        ];
    }

    private function commentBodies(): array
    {
        return [
            'Bunu okumak iyi geldi, tesekkur ederim.',
            'Tam ihtiyacim olan seyi gormus gibi oldum.',
            'Ozellikle son cumle cok dokundu.',
            'Bu tavsiyeyi bugun deneyecegim.',
            'Topluluga boyle paylasimlar cok iyi geliyor.',
        ];
    }

    private function replyBodies(): array
    {
        return [
            '@zehrasenakgul buna ben de katiliyorum, cok iyi gelmis.',
            'Bence de anlatim cok sicak ve guven veriyor.',
            'Ben de ayni noktayi kaydettim, ozellikle son kisim iyi.',
            'Cevaplarda boyle farkli bakislar gormek cok guzel.',
        ];
    }

    private function extraCommentBodies(): array
    {
        return [
            'Bugun bunu okumak tam zamaninda geldi. #iyiolmak',
            'Bu postun devami gelsin, yorumlarda da iyi bir alan olusmus.',
            '@mervekaya ben de boyle hissettim, tesekkurler.',
            'Kisa ama etkisi buyuk bir paylasim olmus.',
        ];
    }

    private function roomMessages(): array
    {
        return [
            'Hos geldiniz, bugun biraz yavaslamak ve nefese donmek icin buradayiz.',
            'Su an bedeninde en cok nerede gerginlik hissediyorsun?',
            'Ben omuzlarimda hissediyorum, bunu fark etmek bile iyi geldi.',
            'Harika, sadece fark etmek bile sinir sistemine guven verir.',
            'Bugun burada olman bile kendine verdigin onemin bir parcasi.',
            'Benzer bir durum yasayan var mi, isterse kisa bir cumleyle paylasabilir.',
            'Bu odada hizli cozumden cok birlikte kalmaya alan aciyoruz.',
            'Kendine su an bir cumle kuracak olsan ne soylemek isterdin?',
            'Ben bugun zihnim yerine bedenimi dinlemeye calisiyorum.',
            'Kucuk molalarin bile duygusal yukunu hafiflettigini fark ettim.',
            'Yargilanmadan konusabilmek burada en iyi gelen sey olabilir.',
            'Ister mikrofonla ister yazarak katil, ritmini sen belirleyebilirsin.',
        ];
    }

    private function makeDemoImage(string $relativePath, string $label, string $hexColor, int $width, int $height): string
    {
        $disk = Storage::disk('public');
        $fullRelative = self::ASSET_ROOT . '/' . ltrim($relativePath, '/');

        if (function_exists('imagecreatetruecolor')) {
            $image = imagecreatetruecolor($width, $height);
            [$r, $g, $b] = $this->hexToRgb($hexColor);
            $background = imagecolorallocate($image, $r, $g, $b);
            $textColor = imagecolorallocate($image, 255, 255, 255);
            $accent = imagecolorallocate($image, max(0, $r - 30), max(0, $g - 30), max(0, $b - 30));

            imagefilledrectangle($image, 0, 0, $width, $height, $background);
            imagefilledellipse($image, (int) ($width * 0.82), (int) ($height * 0.18), (int) ($width * 0.42), (int) ($width * 0.42), $accent);
            imagefilledellipse($image, (int) ($width * 0.18), (int) ($height * 0.78), (int) ($width * 0.36), (int) ($width * 0.36), $accent);

            $wrapped = wordwrap(Str::upper(Str::limit($label, 28, '')), 14, "\n");
            $lines = explode("\n", $wrapped);
            $startY = (int) (($height / 2) - (count($lines) * 14));
            foreach ($lines as $lineIndex => $line) {
                imagestring($image, 5, 36, $startY + ($lineIndex * 22), $line, $textColor);
            }

            ob_start();
            imagepng($image);
            $binary = (string) ob_get_clean();
            imagedestroy($image);
            $disk->put($fullRelative, $binary);
        } else {
            $disk->put($fullRelative, base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9s2KxUQAAAAASUVORK5CYII='));
        }

        return $fullRelative;
    }

    private function makeDemoPdf(string $relativePath, string $title): string
    {
        $fullRelative = self::ASSET_ROOT . '/' . ltrim($relativePath, '/');
        $safeTitle = preg_replace('/[^A-Za-z0-9 \-]/', '', $title) ?: 'Demo Dokuman';
        $pdf = "%PDF-1.4\n1 0 obj<<>>endobj\n2 0 obj<< /Length 44 >>stream\nBT /F1 18 Tf 50 700 Td ({$safeTitle}) Tj ET\nendstream\nendobj\n3 0 obj<< /Type /Page /Parent 4 0 R /Contents 2 0 R >>endobj\n4 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n5 0 obj<< /Type /Catalog /Pages 4 0 R >>endobj\nxref\n0 6\n0000000000 65535 f \n0000000010 00000 n \n0000000031 00000 n \n0000000124 00000 n \n0000000187 00000 n \n0000000244 00000 n \ntrailer<< /Root 5 0 R /Size 6 >>\nstartxref\n299\n%%EOF";
        Storage::disk('public')->put($fullRelative, $pdf);
        return $fullRelative;
    }

    private function makeSilentWav(string $relativePath, int $seconds = 2): string
    {
        $fullRelative = self::ASSET_ROOT . '/' . ltrim($relativePath, '/');
        $sampleRate = 8000;
        $channels = 1;
        $bitsPerSample = 16;
        $numSamples = $sampleRate * max(1, $seconds);
        $dataSize = $numSamples * $channels * ($bitsPerSample / 8);
        $byteRate = $sampleRate * $channels * ($bitsPerSample / 8);
        $blockAlign = $channels * ($bitsPerSample / 8);
        $header = 'RIFF'
            . pack('V', 36 + $dataSize)
            . 'WAVEfmt '
            . pack('VvvVVvv', 16, 1, $channels, $sampleRate, $byteRate, $blockAlign, $bitsPerSample)
            . 'data'
            . pack('V', $dataSize);

        Storage::disk('public')->put($fullRelative, $header . str_repeat("\x00", $dataSize));
        return $fullRelative;
    }

    private function hexToRgb(string $hex): array
    {
        $clean = ltrim($hex, '#');
        if (strlen($clean) === 3) {
            $clean = preg_replace('/(.)/', '$1$1', $clean);
        }

        return [
            hexdec(substr($clean, 0, 2)),
            hexdec(substr($clean, 2, 2)),
            hexdec(substr($clean, 4, 2)),
        ];
    }

    private function deleteStoragePaths(Collection $paths): void
    {
        $normalized = $paths
            ->filter()
            ->map(function ($path) {
                $value = ltrim((string) $path, '/');
                if (str_starts_with($value, 'storage/')) {
                    return substr($value, 8);
                }
                return $value;
            })
            ->filter()
            ->values()
            ->all();

        if ($normalized) {
            Storage::disk('public')->delete($normalized);
        }
    }
}
