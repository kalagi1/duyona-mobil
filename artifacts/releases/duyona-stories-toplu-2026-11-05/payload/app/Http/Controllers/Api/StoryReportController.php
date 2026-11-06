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
        abort_if((int)$story->user_id === (int)$request->user()->id,403);
        abort_unless(app(\App\Services\StoryAccess::class)->canView((int)$request->user()->id,$story),403);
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
