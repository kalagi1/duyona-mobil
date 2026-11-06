<?php

return [
    'secret_key' => env('REVENUECAT_SECRET_KEY'),
    'webhook_secret' => env('REVENUECAT_WEBHOOK_SECRET'),
    'premium_product_ids' => array_values(array_filter([
        env('APPLE_PREMIUM_MONTHLY_PRODUCT_ID', 'com.duyona.premium.monthly'),
        env('APPLE_PREMIUM_YEARLY_PRODUCT_ID', 'com.duyona.premium.yearly'),
    ])),
];
