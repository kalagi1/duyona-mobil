<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Mailgun, Postmark, AWS and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'google_auth' => [
        'client_ids' => array_values(array_filter(array_map(
            static fn ($value) => trim((string) $value),
            explode(',', (string) env('GOOGLE_AUTH_CLIENT_IDS', ''))
        ))),
    ],

    'google_play' => [
        'package_name' => env('GOOGLE_PLAY_PACKAGE_NAME', 'com.duyonaPsyApp'),
        'premium_monthly_product_id' => env('GOOGLE_PLAY_PREMIUM_MONTHLY_PRODUCT_ID', 'duyona_aylik'),
        'premium_yearly_product_id' => env('GOOGLE_PLAY_PREMIUM_YEARLY_PRODUCT_ID', 'duyona_yillik'),
        'license_public_key' => env('GOOGLE_PLAY_LICENSE_PUBLIC_KEY'),
        'service_account_email' => env('GOOGLE_PLAY_SERVICE_ACCOUNT_EMAIL'),
        'service_account_private_key' => env('GOOGLE_PLAY_SERVICE_ACCOUNT_PRIVATE_KEY'),
        'service_account_private_key_id' => env('GOOGLE_PLAY_SERVICE_ACCOUNT_PRIVATE_KEY_ID'),
    ],

    'paytr' => [
        'result_url' => env('PAYTR_RESULT_URL'),
        'checkout_url' => env('PAYTR_CHECKOUT_URL'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

];
