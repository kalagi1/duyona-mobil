<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SudokuLevel extends Model
{
    use HasFactory;

    protected $fillable = [
        'difficulty',
        'level_number',
        'puzzle',
        'solution',
    ];

    protected $casts = [
        'puzzle' => 'array',
        'solution' => 'array',
    ];
}
