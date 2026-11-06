<?php
// Required inside the existing authenticated API group.
use App\Http\Controllers\Api\StoryWidgetController;
\Illuminate\Support\Facades\Route::get('/stories/{story}/stickers/{sticker}',[StoryWidgetController::class,'show'])->middleware('throttle:120,1');
\Illuminate\Support\Facades\Route::put('/stories/{story}/stickers/{sticker}/answer',[StoryWidgetController::class,'answer'])->middleware('throttle:60,1');
