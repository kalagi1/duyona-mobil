<?php

namespace App\Http\Controllers\Api\Room\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RoomResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            "room_title" => $this->room_title,
            "description" => $this->description,
            "room_id" => $this->room_id,
            "room_start_time" => $this->created_at,
            "tags" => $this->tags,
            "user" => $this->user,
            "category" => $this->category
        ];
    }
}
