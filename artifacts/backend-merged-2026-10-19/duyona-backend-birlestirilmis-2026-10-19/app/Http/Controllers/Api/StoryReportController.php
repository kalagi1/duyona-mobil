<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Models\StoryReport;
use Illuminate\Http\Request;

class StoryReportController extends Controller
{
    public function store(Request $request, Story $story)
    {
        $data = $request->validate([
            'reason' => 'required|string|max:2000',
        ]);

        StoryReport::create([
            'story_id' => $story->id,
            'user_id' => $request->user()->id,
            'reason' => $data['reason'],
        ]);

        return response()->json(['status' => 'ok']);
    }
}
