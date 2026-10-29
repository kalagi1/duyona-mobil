<?php
use App\Http\Controllers\Cms\PushCampaignController;
use Illuminate\Support\Facades\Route;

Route::get('/cms/push', [PushCampaignController::class, 'index'])->name('push-panel');
Route::post('/cms/push/login', [PushCampaignController::class, 'login'])->middleware('throttle:5,1')->name('push-panel.login');
Route::post('/cms/push/logout', [PushCampaignController::class, 'logout'])->name('push-panel.logout');
Route::post('/cms/push/campaigns', [PushCampaignController::class, 'create'])->middleware('throttle:10,1')->name('push-panel.create');
Route::get('/cms/push/campaigns/{id}', [PushCampaignController::class, 'status'])->whereUuid('id');
Route::post('/cms/push/campaigns/{id}/batch', [PushCampaignController::class, 'batch'])->whereUuid('id')->middleware('throttle:60,1');
Route::post('/cms/push/campaigns/{id}/receipts', [PushCampaignController::class, 'receipts'])->whereUuid('id')->middleware('throttle:10,1');
