<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RefundRequest extends Model
{
    protected $fillable = [
        'user_id',
        'appointment_id',
        'psychologist_id',
        'amount',
        'cancel_reason',
        'appointment_date',
        'cancelled_at',
        'session_type',
        'session_number',
        'payment_method',
        'card_last4',
        'status',
        'reject_reason',
        'processed_by',
        'processed_at',
        'paytr_refund_reference_no',
        'paytr_refund_payload',
        'paytr_refund_error',
        'paytr_refunded_at',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'appointment_date' => 'datetime',
        'cancelled_at' => 'datetime',
        'processed_at' => 'datetime',
        'paytr_refund_payload' => 'array',
        'paytr_refunded_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function psychologist(): BelongsTo
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(Appointment::class);
    }

    public function processor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'processed_by');
    }
}
