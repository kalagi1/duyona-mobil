<?php
use App\Http\Controllers\Api\ApplePremiumController;
use Illuminate\Support\Facades\Route;
Route::middleware(['auth:sanctum','check.status','throttle:30,1'])->group(function () {
    Route::post('/premium/apple/start',[ApplePremiumController::class,'start']);
    Route::post('/premium/apple/confirm',[ApplePremiumController::class,'confirm']);
    Route::post('/premium/apple/sync',[ApplePremiumController::class,'sync']);
});
Route::post('/premium/apple/notifications',[ApplePremiumController::class,'notifications'])->middleware('throttle:120,1');
