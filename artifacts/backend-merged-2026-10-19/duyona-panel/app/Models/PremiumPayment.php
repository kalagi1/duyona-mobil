<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PremiumPayment extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'plan_code',
        'plan_name',
        'merchant_oid',
        'checkout_token',
        'status',
        'provider',
        'amount',
        'currency',
        'store_product_id',
        'store_package_name',
        'store_purchase_token',
        'provider_order_id',
        'iframe_token',
        'paytr_payment_type',
        'paytr_error',
        'paid_at',
        'verified_at',
        'expires_at',
        'meta',
    ];

    protected $casts = [
        'amount' => 'integer',
        'paid_at' => 'datetime',
        'verified_at' => 'datetime',
        'expires_at' => 'datetime',
        'meta' => 'array',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
