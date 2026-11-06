<?php

use App\Http\Controllers\Cms\AuthController as CmsAuthController;
use App\Http\Controllers\Cms\SiteContentController;
use App\Http\Controllers\Api\CertificateController;
use App\Http\Controllers\Api\MarketplacePayoutController;
use App\Http\Controllers\SiteController;
use App\Http\Controllers\PublicAccountActionController;
use App\Http\Controllers\Api\PaytrPaymentController;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Route;

// Storage fallback: public/storage symlink oluşturulamayan ortamlarda
// (ör. FAT/exFAT sürücüler) storage/app/public içeriğini doğrudan serve eder.
Route::get('/storage/{path}', function ($path) {
    $fullPath = storage_path('app/public/' . $path);
    if (!is_file($fullPath)) {
        abort(404);
    }
    return response()->file($fullPath);
})->where('path', '.*');

Route::get('/', [SiteController::class, 'show']);

Route::get('/paytr/mobile-checkout/{session}', [PaytrPaymentController::class, 'checkoutPage']);
Route::get('/paytr/direct-checkout/{session}', [PaytrPaymentController::class, 'directCheckoutPage']);
Route::get('/paytr/mobile-result/{session}', [PaytrPaymentController::class, 'resultPage']);
Route::post('/paytr/callback', [PaytrPaymentController::class, 'callback']);
Route::post('/paytr/platform-transfer/callback', [MarketplacePayoutController::class, 'callback']);
Route::get('/sertifika/{certificateId}/{signature}', [CertificateController::class, 'publicDownload'])
    ->name('certificates.public-view');

Route::get('/about', [SiteController::class, 'about']);
Route::get('/services', [SiteController::class, 'services']);
Route::get('/team', [SiteController::class, 'team']);

Route::get('/cms/login', [CmsAuthController::class, 'showLogin'])->name('cms.login');
Route::post('/cms/login', [CmsAuthController::class, 'login']);
Route::post('/cms/logout', [CmsAuthController::class, 'logout']);

Route::get('/login', function () {
    return redirect('/cms/login');
})->name('login');

Route::get('/cms/site', [SiteContentController::class, 'edit']);
Route::post('/cms/site', [SiteContentController::class, 'update']);



Route::get('/hesap-silme', [PublicAccountActionController::class, 'showAccountDelete'])->name('public.account-delete.show');
Route::post('/hesap-silme/kod-gonder', [PublicAccountActionController::class, 'sendAccountDeleteCode'])->name('public.account-delete.send-code');
Route::post('/hesap-silme/onayla', [PublicAccountActionController::class, 'confirmAccountDelete'])->name('public.account-delete.confirm');

Route::get('/veri-silme', [PublicAccountActionController::class, 'showDataDelete'])->name('public.data-delete.show');
Route::post('/veri-silme/kod-gonder', [PublicAccountActionController::class, 'sendDataDeleteCode'])->name('public.data-delete.send-code');
Route::post('/veri-silme/onayla', [PublicAccountActionController::class, 'confirmDataDelete'])->name('public.data-delete.confirm');

Route::get('/admin/{any?}', function () {
    return view('app');
})->where('any', '.*');

Route::get('/psikolog/{any?}', function () {
    return view('app');
})->where('any', '.*');


Route::get('/run-migrations', function () {
    try {
        Artisan::call('migrate', ['--force' => true]);

        $output = trim(Artisan::output());

        return response()->make(
            '<h1>Migration basarili</h1><pre>' . e($output ?: 'Migration tamamlandi.') . '</pre>',
            200,
            ['Content-Type' => 'text/html; charset=UTF-8']
        );
    } catch (\Throwable $exception) {
        return response()->make(
            '<h1>Migration basarisiz</h1><pre>' . e($exception->getMessage()) . '</pre>',
            500,
            ['Content-Type' => 'text/html; charset=UTF-8']
        );
    }
});


require __DIR__.'/push-panel.php';

// Temporary live-room seed tool (admin only).
require __DIR__.'/demo-live-room.php';
