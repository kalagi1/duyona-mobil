<?php

namespace App\Http\Controllers\Api\Post\Relations\PostComment\Resources;

use App\Http\Controllers\Api\User\Resources\UserProfileInfoResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Auth;

class PostCommentResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            "id" => $this->id,
            "comment" => $this->comment,
            "childs" => PostCommentResource::collection($this->childs),
            "user" => new UserProfileInfoResource($this->user),
            "like_count" => $this->like_count,
            "liked" => $this->isLikedByAuthUser()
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
