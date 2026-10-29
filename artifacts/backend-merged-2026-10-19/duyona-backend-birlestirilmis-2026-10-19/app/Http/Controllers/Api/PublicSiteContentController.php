<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SiteContent;
use Illuminate\Http\JsonResponse;

class PublicSiteContentController extends Controller
{
    public function index(): JsonResponse
    {
        $items = SiteContent::query()->get(['key', 'data', 'updated_at']);

        $content = [];
        $updatedAt = null;

        foreach ($items as $item) {
            $content[$item->key] = $item->data ?? [];
            if ($updatedAt === null || $item->updated_at?->gt($updatedAt)) {
                $updatedAt = $item->updated_at;
            }
        }

        return response()->json([
            'success' => true,
            'content' => $content,
            'updated_at' => $updatedAt?->toISOString(),
        ]);
    }
}

