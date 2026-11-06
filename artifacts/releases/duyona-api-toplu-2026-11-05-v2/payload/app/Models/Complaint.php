<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Complaint extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'title',
        'description',
        'budget',
        'status',
        'accepted_offer_id',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function offers()
    {
        return $this->hasMany(ComplaintOffer::class);
    }

    public function acceptedOffer()
    {
        return $this->belongsTo(ComplaintOffer::class, 'accepted_offer_id');
    }
}
