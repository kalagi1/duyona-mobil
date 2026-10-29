<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PsychologistTestResponse extends Model
{
    use HasFactory;

    protected $fillable = [
        'assignment_id',
        'answers',
        'score',
        'result_label',
        'submitted_at',
    ];

    protected $casts = [
        'answers' => 'array',
        'submitted_at' => 'datetime',
    ];

    public function assignment()
    {
        return $this->belongsTo(PsychologistTestAssignment::class, 'assignment_id');
    }
}
