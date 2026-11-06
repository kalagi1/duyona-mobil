<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SudokuProgress extends Model
{
    use HasFactory;

    protected $table = 'sudoku_progress';

    protected $fillable = [
        'user_id',
        'sudoku_level_id',
        'status',
        'started_at',
        'completed_at',
        'duration_seconds',
        'mistakes',
        'lives_remaining',
    ];

    protected $casts = [
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function level()
    {
        return $this->belongsTo(SudokuLevel::class, 'sudoku_level_id');
    }
}
