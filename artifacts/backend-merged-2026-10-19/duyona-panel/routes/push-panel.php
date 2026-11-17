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
Route::get('/cms/push/managed-campaigns', [PushCampaignController::class, 'campaigns'])->name('push-panel.campaigns');
Route::post('/cms/push/managed-campaigns', [PushCampaignController::class, 'schedule'])->name('push-panel.schedule');
Route::put('/cms/push/managed-campaigns/{campaign}', [PushCampaignController::class, 'updateCampaign'])->whereUuid('campaign');
Route::delete('/cms/push/managed-campaigns/{campaign}', [PushCampaignController::class, 'cancelCampaign'])->whereUuid('campaign');
Route::post('/cms/push/content-pool', [PushCampaignController::class, 'createContent'])->name('push-panel.content.create');
Route::delete('/cms/push/content-pool/{content}', [PushCampaignController::class, 'deleteContent'])->whereNumber('content');

Route::post('/cms/push/firebase', [PushCampaignController::class, 'saveFirebase'])->middleware('throttle:5,1')->name('push-panel.firebase');
