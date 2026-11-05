<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Story;
use App\Services\{StoryAccess, StoryResharing};
use Illuminate\Http\Request;

class StoryReshareController extends Controller
{
    public function source(Request $request, Story $story, StoryResharing $resharing)
    {
        $viewer = (int) $request->user()->id;
        abort_unless($resharing->available() && $story->reshare_source && app(StoryAccess::class)->canView($viewer, $story), 404);
        $target = $resharing->target($viewer, $story->reshare_source, (int) $story->user_id);
        abort_unless($target, 404);
        return response()->json($target)->header('Cache-Control', 'private, no-store');
    }

    public function permission(Request $request, Story $story, StoryResharing $resharing)
    {
        abort_unless($resharing->available(), 503);
        abort_unless((int) $story->user_id === (int) $request->user()->id, 403);
        $data = $request->validate(['resharing_allowed' => 'required|boolean']);
        $story->update($data);
        return response()->json(['resharing_allowed' => (bool) $story->resharing_allowed]);
    }
}
