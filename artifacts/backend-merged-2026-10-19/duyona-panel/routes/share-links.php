<?php

use App\Http\Controllers\ShareLinkController;
use Illuminate\Support\Facades\Route;

Route::get('/share/{kind}/{id}', [ShareLinkController::class, 'show'])
    ->whereIn('kind', ['post', 'profile', 'room'])
    ->where('id', '[A-Za-z0-9_-]{1,128}');
