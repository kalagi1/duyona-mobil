<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Post;
use App\Models\PostReport;
use Illuminate\Http\Request;

class PostReportController extends Controller
{
    public function store(Request $request, Post $post)
    {
        $data = $request->validate([
            'reason' => 'required|string|max:2000',
        ]);

        PostReport::create([
            'post_id' => $post->id,
            'user_id' => $request->user()->id,
            'reason' => $data['reason'],
        ]);

        return response()->json(['status' => 'ok']);
    }
}
