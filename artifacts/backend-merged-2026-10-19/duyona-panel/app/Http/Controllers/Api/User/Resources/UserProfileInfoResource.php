<?php

namespace App\Http\Controllers\Api\User\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserProfileInfoResource extends JsonResource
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
            "name" => $this->name,
            "profile_image" => $this->profile_image,
            "username" => $this->username,
            "is_online" => (bool) $this->is_online,
            "last_seen_at" => $this->last_seen_at,
            "following_count" => $this->following_count,
            "follower_count" => $this->follower_count,
            "is_followed" => $this->is_followed,
            "followed_status" => $this->followed_status,
            "is_private" => $this->private_account,
            "have_follow_request" => $this->have_follow_request
        ];
    }
}
