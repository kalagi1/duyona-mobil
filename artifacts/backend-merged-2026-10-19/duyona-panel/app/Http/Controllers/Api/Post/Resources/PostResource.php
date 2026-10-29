<?php

namespace App\Http\Controllers\Api\Post\Resources;

use App\Http\Controllers\Api\Post\Relations\PostImage\Resources\PostImageResource;
use App\Http\Controllers\Api\User\Resources\UserResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Auth;

class PostResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            "id" => $this['id'] ?? null,
            "content" => $this['content'] ?? null,
            "like_count" => $this['like_count'] ?? 0,
            "comment_count" => $this['comment_count'] ?? 0,
            "viewer_count" => $this['viewer_count'] ?? 0,

            // user bilgisi
            "user" => $this['user'] ?? null,

            // post image listesi
            "images" => $this['images'] ?? [],

            // liked by auth user (Elastic'te liked_user_ids saklanıyorsa)
            "liked" => isset($this['liked_user_ids']) ? in_array(auth()->guard('sanctum')->id(), $this['liked_user_ids']) : false,

            // post zamanı
            "post_time" => $this['created_at'] ?? null,
        ];
    }

    private function isLikedByAuthUser(): bool
    {
        $user = Auth::guard('sanctum')->user();

        if (!$user) {
            return false; // token yoksa false
        }

        return $this->likes()
            ->where('user_id', $user->id)
            ->exists();
    }
}
