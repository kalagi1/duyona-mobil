<?php

use App\Http\Controllers\Api\RevenueCatController;
use Illuminate\Support\Facades\Route;

Route::post('/premium/revenuecat/sync', [RevenueCatController::class, 'sync'])
    ->middleware(['auth:sanctum', 'check.status', 'throttle:30,1']);
Route::post('/premium/revenuecat/webhook', [RevenueCatController::class, 'webhook'])
    ->middleware('throttle:120,1');
