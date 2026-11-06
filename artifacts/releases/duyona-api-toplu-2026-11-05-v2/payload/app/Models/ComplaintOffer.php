<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ComplaintOffer extends Model
{
    use HasFactory;

    protected $fillable = [
        'complaint_id',
        'psychologist_id',
        'price',
        'message',
        'status',
    ];

    public function complaint()
    {
        return $this->belongsTo(Complaint::class);
    }

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }
}
