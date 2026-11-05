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

        \Illuminate\Support\Facades\DB::transaction(function() use($request,$story,$data) {
            $locked = Story::whereKey($story->id)->lockForUpdate()->firstOrFail();
            abort_unless(app(\App\Services\StoryAccess::class)->canView((int) $request->user()->id, $locked), 403);
            StoryReport::firstOrCreate(['story_id'=>$story->id,'user_id'=>$request->user()->id],['reason'=>$data['reason']]);
        },3);

        return response()->json(['status' => 'ok']);
    }
}
