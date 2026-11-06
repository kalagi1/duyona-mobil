<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class GameScore extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'game',
        'best_score',
        'last_score',
        'payload',
    ];

    protected function casts(): array
    {
        return [
            'best_score' => 'integer',
            'last_score' => 'integer',
            'payload' => 'array',
        ];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
