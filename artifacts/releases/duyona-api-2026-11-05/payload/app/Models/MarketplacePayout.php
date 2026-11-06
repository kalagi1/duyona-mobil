<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MarketplacePayout extends Model
{
    protected $fillable = [
        'appointment_id',
        'paytr_payment_session_id',
        'psychologist_id',
        'client_user_id',
        'merchant_oid',
        'trans_id',
        'gross_amount',
        'commission_rate',
        'commission_amount',
        'stopaj_rate',
        'stopaj_amount',
        'net_amount',
        'currency',
        'transfer_name',
        'transfer_iban',
        'eligible_at',
        'status',
        'attempts',
        'paytr_reference',
        'paytr_response',
        'failure_reason',
        'transferred_at',
    ];

    protected $casts = [
        'gross_amount' => 'decimal:2',
        'commission_rate' => 'decimal:2',
        'commission_amount' => 'decimal:2',
        'stopaj_rate' => 'decimal:2',
        'stopaj_amount' => 'decimal:2',
        'net_amount' => 'decimal:2',
        'eligible_at' => 'datetime',
        'paytr_response' => 'array',
        'transferred_at' => 'datetime',
    ];

    public function appointment()
    {
        return $this->belongsTo(Appointment::class);
    }

    public function paymentSession()
    {
        return $this->belongsTo(PaytrPaymentSession::class, 'paytr_payment_session_id');
    }

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    public function client()
    {
        return $this->belongsTo(User::class, 'client_user_id');
    }
}
