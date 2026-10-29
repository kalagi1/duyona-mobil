<?php

namespace App\Http\Controllers\Api\User\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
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
            "email" => $this->email,
            "is_room_admin" => (bool) $this->is_room_admin,
            "can_create_room" => (bool) $this->is_room_admin,
            "is_online" => (bool) $this->is_online,
            "last_seen_at" => $this->last_seen_at,
        ];
    }
}
