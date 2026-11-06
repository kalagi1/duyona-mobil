<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Appointment extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'client_user_id',
        'appointment_type',
        'appointment_username',
        'date',
        'start_time',
        'appointment_time',
        'note',
        'status',
        'cancelled_at',
        'cancelled_by_user_id',
        'cancellation_reason',
        'refund_amount',
        'refund_status',
        'rescheduled_at',
        'rescheduled_from_date',
        'rescheduled_from_time',
        'completed_by_psychologist_at',
        'completed_by_client_confirmed_at',
        'completed_by_client_at',
        'rating',
        'rating_tags',
        'rating_note',
        'rating_anonymous',
        'reminder_sent_at',
        'completion_requested_at',
    ];

    protected $casts = [
        'cancelled_at' => 'datetime',
        'refund_amount' => 'decimal:2',
        'rescheduled_at' => 'datetime',
        'rescheduled_from_date' => 'date',
        'completed_by_psychologist_at' => 'datetime',
        'completed_by_client_confirmed_at' => 'datetime',
        'completed_by_client_at' => 'datetime',
        'rating_tags' => 'array',
        'rating_anonymous' => 'boolean',
        'reminder_sent_at' => 'datetime',
        'completion_requested_at' => 'datetime',
    ];

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function client()
    {
        return $this->belongsTo(User::class, 'client_user_id');
    }

    public function cancelledBy()
    {
        return $this->belongsTo(User::class, 'cancelled_by_user_id');
    }

    public function messages()
    {
        return $this->hasMany(AppointmentMessage::class);
    }
}
