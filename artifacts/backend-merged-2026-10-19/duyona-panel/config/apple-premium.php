<?php

$privateKeyPath = trim((string) env('APPLE_IAP_PRIVATE_KEY_PATH'));
if ($privateKeyPath !== '' && !preg_match('~^(?:[/\\\\]|[A-Za-z]:[/\\\\])~', $privateKeyPath)) {
    $privateKeyPath = base_path($privateKeyPath);
}

return [
    'bundle_id' => env('APPLE_BUNDLE_ID', 'com.duyonaPsyApp'),
    'issuer_id' => env('APPLE_IAP_ISSUER_ID'),
    'key_id' => env('APPLE_IAP_KEY_ID'),
    'private_key_path' => $privateKeyPath,
    'allow_sandbox' => env('APPLE_IAP_ALLOW_SANDBOX', false),
    'root_certificate' => resource_path('certificates/AppleRootCA-G3.pem'),
    // Existing purchases made before migration can be claimed once using a signed receipt.
    'legacy_before' => env('APPLE_PREMIUM_LEGACY_BEFORE', '1970-01-01T00:00:00Z'),
    'products' => [
        'monthly' => env('APPLE_PREMIUM_MONTHLY_PRODUCT_ID', 'com.duyona.premium.monthly'),
        'yearly' => env('APPLE_PREMIUM_YEARLY_PRODUCT_ID', 'com.duyona.premium.yearly'),
    ],
];
