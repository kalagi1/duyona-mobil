<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PaytrPaymentSession extends Model
{
    use HasFactory;

    protected $fillable = [
        'session_uuid',
        'merchant_oid',
        'user_id',
        'psychologist_id',
        'appointment_id',
        'date',
        'hour',
        'service_area_title',
        'note',
        'amount',
        'amount_paid',
        'currency',
        'status',
        'paytr_status',
        'payment_type',
        'failed_reason_code',
        'failed_reason_message',
        'user_ip',
        'checkout_url',
        'request_payload',
        'callback_payload',
        'expires_at',
        'paid_at',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'amount_paid' => 'decimal:2',
        'hour' => 'integer',
        'request_payload' => 'array',
        'callback_payload' => 'array',
        'expires_at' => 'datetime',
        'paid_at' => 'datetime',
    ];

    public function getRouteKeyName(): string
    {
        return 'session_uuid';
    }

    public function user()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    public function appointment()
    {
        return $this->belongsTo(Appointment::class);
    }
}
