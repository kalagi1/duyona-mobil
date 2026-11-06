<?php

namespace App\Http\Controllers\Api\Post\Relations\PostImage\Resources;

use App\Http\Controllers\Api\User\Resources\UserResource;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PostImageResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            "image" => $this->image,
        ];
    }
}
