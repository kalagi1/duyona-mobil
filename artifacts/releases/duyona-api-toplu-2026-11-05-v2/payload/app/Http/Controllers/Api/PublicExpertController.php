<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Appointment;
use App\Models\Certificate;
use App\Models\Post;
use App\Models\User;
use App\Models\UserAward;
use App\Models\UserCertificate;
use App\Models\UserEducation;
use App\Models\UserMembership;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;

/**
 * duyona.com için herkese açık, salt okunur uzman uç noktaları.
 * Yalnızca beyaz listedeki alanlar döner: e-posta, telefon, IBAN, iç ID, fiyat, çalışma saati YOK.
 */
class PublicExpertController extends Controller
{
    private const CACHE_TTL = 120;
    // Puan ve seans sayısı, yeterli veri oluşana kadar herkese açık sayfada gösterilmez (1-2 değerlendirme zayıf bir sosyal kanıt olur).
    private const MIN_REVIEWS_PUBLIC = 3;
    private const MIN_SESSIONS_PUBLIC = 10;
    private const MAX_EXPERTS = 16;
    private const BIO_LIMIT_CARD = 220;
    private const POSTS_PER_PAGE = 12;
    private const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'gif'];

    /** Gönderi silinince/arşivlenince, onay değişince çağrılır; önbellek anahtarlarını geçersiz kılar. */
    public static function bust(): void
    {
        Cache::forever('public_experts_ver', ((int) Cache::get('public_experts_ver', 1)) + 1);
    }

    private function cacheKey(string $name): string
    {
        return 'public_experts:' . (int) Cache::get('public_experts_ver', 1) . ':' . $name;
    }

    private function respond(array $payload, int $status = 200): JsonResponse
    {
        return response()->json($payload, $status)
            ->header('Cache-Control', 'public, max-age=60, s-maxage=60');
    }

    private function slugFor(User $user): string
    {
        $slug = Str::slug((string) $user->name, '-', 'tr');

        return $slug !== '' ? $slug : 'psikolog-' . $user->id;
    }

    /** slug => kullanıcı id (web'de görünebilen psikologlar). Adres hem slug hem eski kullanıcı adıyla çalışır. */
    private function slugMap(): array
    {
        return Cache::remember($this->cacheKey('slugmap'), self::CACHE_TTL, function () {
            $map = [];
            foreach ($this->eligibleExperts()->get(['id', 'name']) as $expert) {
                $slug = $this->slugFor($expert);
                if (isset($map[$slug])) {
                    $slug .= '-' . $expert->id; // aynı ad iki kişide olursa çakışmayı önle
                }
                $map[$slug] = (int) $expert->id;
            }

            return $map;
        });
    }

    private function idsForKey(string $key): array
    {
        $id = $this->slugMap()[Str::lower($key)] ?? null;

        return $id ? [$id] : [];
    }

    /** Web'de görünebilecek psikologlar: onaylı, aktif, açık hesap ve web onayı veren. */
    private function eligibleExperts(): Builder
    {
        return User::query()
            ->where('role', 'psychologist')
            ->where('is_psychologist_approved', true)
            ->where('show_on_web', true)
            ->where('is_banned', false)
            ->where('is_suspended', false)
            ->where('is_private_account', false);
    }

    /** Herkese açık paylaşım: arşivlenmemiş, anonim olmayan, gündem/topluluk dışı. */
    private function publicPosts(): Builder
    {
        return Post::query()
            ->where('is_archived', false)
            ->where('is_anonymous', false)
            ->whereNull('agenda_id')
            ->where(function ($query) {
                $query->whereNull('tags')
                    ->orWhereJsonDoesntContain('tags', Post::COMMUNITY_TAG_WEB_PSYCHOLOGIST);
            })
            ->whereHas('user', function ($query) {
                $query->where('role', 'psychologist')
                    ->where('is_psychologist_approved', true)
                    ->where('show_on_web', true)
                    ->where('is_banned', false)
                    ->where('is_suspended', false)
                    ->where('is_private_account', false);
            });
    }

    private function storagePath(?string $path): ?string
    {
        $path = ltrim((string) $path, '/');
        if ($path === '') {
            return null;
        }

        return str_starts_with($path, 'storage/') ? $path : 'storage/' . $path;
    }

    private function plain(?string $text, int $limit = 0): string
    {
        $text = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', strip_tags((string) $text)) ?? '');

        return $limit > 0 ? Str::limit($text, $limit, '…') : $text;
    }

    /** Masa yöneticisi eğitimini tamamlayıp sertifika almış mı? (sertifika kimliği/dosyası dışarı verilmez) */
    private function hasRoomManagerCertificate(int $userId): bool
    {
        return Certificate::query()
            ->where('user_id', $userId)
            ->whereHas('course', fn ($query) => $query->where('is_room_training', true))
            ->exists();
    }

    /**
     * Uygulamanın gönderi metnine eklediği iç kodları temizler ve gönderi türünü ayırır:
     *  - "__DUYONA_TEXT_POST_META__=..." (metin gönderisinin renk/yazı tipi bilgisi) çıkarılır,
     *  - baştaki "[Düşünce]" gibi tür etiketi ayrılır,
     *  - *vurgu* yıldızları kaldırılır.
     * @return array{0: string, 1: ?string} [temiz metin, tür]
     */
    private function cleanCaption(?string $caption): array
    {
        $text = (string) $caption;
        $text = preg_replace('/\s*__DUYONA_TEXT_POST_META__=\S*/u', '', $text) ?? $text;

        $kind = null;
        if (preg_match('/^\s*\[([^\]]{1,24})\]\s*/u', $text, $m)) {
            $kind = trim($m[1]);
            $text = substr($text, strlen($m[0]));
        }

        $text = preg_replace('/\*(.+?)\*/us', '$1', $text) ?? $text;
        $text = preg_replace("/\n{3,}/", "\n\n", str_replace("\r", '', $text)) ?? $text;

        return [trim($text), $kind];
    }

    private function expertCard(User $user, bool $full = false): array
    {
        return [
            'slug' => $this->slugFor($user),
            'username' => $user->username,
            'name' => $user->name,
            'title' => $user->title ? $this->plain($user->title, 80) : null,
            'bio' => $this->plain($user->bio, $full ? 0 : self::BIO_LIMIT_CARD),
            'photo' => $this->storagePath($user->profile_image ?: $user->avatar_url),
            'specialties' => $user->serviceAreas->pluck('title')->filter()->values()->all(),
            'experience_years' => $user->experience_years ? (int) $user->experience_years : null,
            'room_manager' => $this->hasRoomManagerCertificate((int) $user->id),
        ];
    }

    /**
     * Profil sayfası için ek bilgiler. Danışan verisi YOK: değerlendirme listesi/yorumları ve danışan adları dönmez,
     * yalnızca toplam puan ve sayılar (eşik üstündeyse) döner.
     */
    private function expertDetails(User $user): array
    {
        $ratings = Appointment::query()->where('user_id', $user->id)->whereNotNull('rating');
        $reviewCount = (int) (clone $ratings)->count();
        $ratingAvg = $reviewCount > 0 ? round((float) (clone $ratings)->avg('rating'), 1) : null;
        $sessions = (int) Appointment::query()->where('user_id', $user->id)->whereNotNull('completed_by_client_confirmed_at')->count();
        $showRating = $reviewCount >= self::MIN_REVIEWS_PUBLIC;

        $text = fn ($value, int $limit = 0) => $value !== null && trim((string) $value) !== '' ? $this->plain((string) $value, $limit) : null;

        return [
            'session_price' => (float) $user->session_price > 0 ? (int) round((float) $user->session_price) : null,
            'rating' => $showRating ? $ratingAvg : null,
            'review_count' => $showRating ? $reviewCount : null,
            'completed_sessions' => $sessions >= self::MIN_SESSIONS_PUBLIC ? $sessions : null,
            'educations' => UserEducation::where('user_id', $user->id)
                ->where('is_approved', true)
                ->where('school', '!=', 'Başvuru Belgesi')
                ->orderByDesc('end_year')->orderByDesc('start_year')
                ->get(['school', 'degree', 'field', 'start_year', 'end_year', 'is_continue'])
                ->map(fn ($e) => [
                    'school' => $text($e->school, 160),
                    'degree' => $text($e->degree, 80),
                    'field' => $text($e->field, 120),
                    'start_year' => $e->start_year ? (int) $e->start_year : null,
                    'end_year' => $e->end_year ? (int) $e->end_year : null,
                    'is_continue' => (bool) $e->is_continue,
                ])->values()->all(),
            'certificates' => UserCertificate::where('user_id', $user->id)
                ->where('is_approved', true)
                ->latest()
                ->get(['title', 'organization', 'year'])
                ->map(fn ($c) => [
                    'title' => $text($c->title, 200),
                    'organization' => $text($c->organization, 160),
                    'year' => $c->year ? (int) $c->year : null,
                ])->values()->all(),
            'memberships' => UserMembership::where('user_id', $user->id)->ordered()->get()
                ->map(fn ($m) => [
                    'organization' => $text($m->organization, 160),
                    'role' => $text($m->role, 80),
                    'start_date' => optional($m->start_date)->toDateString(),
                    'end_date' => optional($m->end_date)->toDateString(),
                    'is_current' => (bool) $m->is_current,
                ])->values()->all(),
            'awards' => UserAward::where('user_id', $user->id)->ordered()->get()
                ->map(fn ($a) => [
                    'title' => $text($a->title, 200),
                    'issuer' => $text($a->issuer, 160),
                    'awarded_at' => optional($a->awarded_at)->toDateString(),
                    'description' => $text($a->description, 300),
                ])->values()->all(),
        ];
    }

    private function postItem(Post $post): array
    {
        $images = $post->media
            ->map(fn ($media) => $this->storagePath($media->path))
            ->filter(fn ($path) => $path && in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), self::IMAGE_EXTENSIONS, true))
            ->values()
            ->all();

        [$caption, $kind] = $this->cleanCaption($post->caption);

        return [
            'title' => $post->title ? $this->plain($post->title, 120) : null,
            'kind' => $kind,
            'text' => $this->plain($caption),
            'images' => array_slice($images, 0, 4),
            'published_at' => optional($post->created_at)->toIso8601String(),
            'author' => [
                'username' => $post->user->username,
                'name' => $post->user->name,
                'title' => $post->user->title ? $this->plain($post->user->title, 80) : null,
                'photo' => $this->storagePath($post->user->profile_image ?: $post->user->avatar_url),
            ],
        ];
    }

    private function decodeCursor(?string $cursor): ?int
    {
        if (!$cursor) {
            return null;
        }

        try {
            $id = (int) Crypt::decryptString($cursor);
        } catch (DecryptException) {
            return null;
        }

        return $id > 0 ? $id : null;
    }

    public function index(Request $request): JsonResponse
    {
        $limit = max(1, min((int) $request->query('limit', self::MAX_EXPERTS), self::MAX_EXPERTS));

        $items = Cache::remember($this->cacheKey('list:' . $limit), self::CACHE_TTL, function () use ($limit) {
            return $this->eligibleExperts()
                ->with('serviceAreas:id,title')
                ->select('id', 'name', 'username', 'title', 'bio', 'profile_image', 'avatar_url', 'experience_years')
                // Sıralama: puan, eşitse masa yöneticisi sertifikası olanlar, sonra yorum sayısı, sonra platformda daha eski olan, sonra ad
                ->orderByRaw('COALESCE(rating_avg, 0) DESC')
                ->orderByRaw('EXISTS (SELECT 1 FROM certificates ce JOIN courses co ON co.id = ce.course_id WHERE ce.user_id = users.id AND co.is_room_training = 1) DESC')
                ->orderByRaw('COALESCE(rating_count, 0) DESC')
                ->orderByRaw('COALESCE(psychologist_approved_at, created_at) ASC')
                ->orderBy('name')
                ->limit($limit)
                ->get()
                ->map(fn (User $user) => $this->expertCard($user))
                ->values()
                ->all();
        });

        return $this->respond(['items' => $items]);
    }

    public function show(string $username): JsonResponse
    {
        $key = $this->cacheKey('show:' . Str::lower($username));

        $expert = Cache::remember($key, self::CACHE_TTL, function () use ($username) {
            $user = $this->eligibleExperts()
                ->with('serviceAreas:id,title')
                ->select('id', 'name', 'username', 'title', 'bio', 'profile_image', 'avatar_url', 'experience_years', 'session_price')
                ->where(fn ($q) => $q->where('username', $username)->orWhereIn('id', $this->idsForKey($username)))
                ->first();

            return $user ? ($this->expertCard($user, true) + $this->expertDetails($user)) : null;
        });

        if (!$expert) {
            return $this->respond(['message' => 'Uzman bulunamadı.'], 404);
        }

        return $this->respond(['expert' => $expert]);
    }

    public function posts(Request $request, string $username): JsonResponse
    {
        $afterId = $this->decodeCursor($request->query('cursor'));
        $key = $this->cacheKey('posts:' . Str::lower($username) . ':' . ($afterId ?? 0));

        $payload = Cache::remember($key, self::CACHE_TTL, function () use ($username, $afterId) {
            $expert = $this->eligibleExperts()
                ->where(fn ($q) => $q->where('username', $username)->orWhereIn('id', $this->idsForKey($username)))
                ->first(['id']);
            if (!$expert) {
                return null;
            }

            $query = $this->publicPosts()
                ->where('user_id', $expert->id)
                ->with(['user:id,name,username,title,profile_image,avatar_url', 'media'])
                ->orderByDesc('id');

            if ($afterId) {
                $query->where('id', '<', $afterId);
            }

            $rows = $query->limit(self::POSTS_PER_PAGE + 1)->get();
            $hasMore = $rows->count() > self::POSTS_PER_PAGE;
            $page = $rows->take(self::POSTS_PER_PAGE);

            return [
                'items' => $page->map(fn (Post $post) => $this->postItem($post))->values()->all(),
                'next_cursor' => $hasMore ? Crypt::encryptString((string) $page->last()->id) : null,
            ];
        });

        if ($payload === null) {
            return $this->respond(['message' => 'Uzman bulunamadı.'], 404);
        }

        return $this->respond($payload);
    }

    /** Psikolog kendi web görünürlüğünü okur. */
    public function myVisibility(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Bu ayar yalnızca psikologlar içindir.'], 403);
        }

        return response()->json([
            'show_on_web' => (bool) $user->show_on_web,
            'web_consent_at' => optional($user->web_consent_at)->toIso8601String(),
            'eligible' => (bool) $user->is_psychologist_approved && !$user->is_private_account,
        ]);
    }

    /** Psikolog duyona.com'da görünmeyi açar/kapatır. */
    public function updateMyVisibility(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user->role !== 'psychologist') {
            return response()->json(['message' => 'Bu ayar yalnızca psikologlar içindir.'], 403);
        }

        $data = $request->validate(['show_on_web' => 'required|boolean']);

        $this->setVisibility($user, (bool) $data['show_on_web']);

        return response()->json([
            'show_on_web' => (bool) $user->show_on_web,
            'web_consent_at' => optional($user->web_consent_at)->toIso8601String(),
        ]);
    }

    /** Admin, psikolog adına web görünürlüğünü açar/kapatır (psikolog onayı sözlü/yazılı alınmış olmalı). */
    public function adminUpdateVisibility(Request $request, User $psychologist): JsonResponse
    {
        if ($request->user()->role !== 'admin') {
            return response()->json(['message' => 'Yetkisiz işlem.'], 403);
        }
        if ($psychologist->role !== 'psychologist') {
            return response()->json(['message' => 'Psikolog bulunamadı.'], 404);
        }

        $data = $request->validate(['show_on_web' => 'required|boolean']);

        $this->setVisibility($psychologist, (bool) $data['show_on_web']);

        return response()->json([
            'id' => $psychologist->id,
            'show_on_web' => (bool) $psychologist->show_on_web,
            'web_consent_at' => optional($psychologist->web_consent_at)->toIso8601String(),
        ]);
    }

    private function setVisibility(User $user, bool $visible): void
    {
        $user->forceFill([
            'show_on_web' => $visible,
            'web_consent_at' => $visible ? now() : null,
        ])->save();

        self::bust();
    }
}
