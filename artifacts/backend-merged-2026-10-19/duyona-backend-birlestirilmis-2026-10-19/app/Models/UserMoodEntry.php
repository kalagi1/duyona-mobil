<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class UserMoodEntry extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'mood_key',
        'mood_value',
        'note',
        'recorded_on',
    ];

    protected $casts = [
        'mood_value' => 'integer',
        'recorded_on' => 'date',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
