<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PsychologistTest extends Model
{
    use HasFactory;

    protected $fillable = [
        'psychologist_id',
        'title',
        'description',
        'scoring',
        'result_bands',
        'is_archived',
    ];

    protected $casts = [
        'result_bands' => 'array',
        'is_archived' => 'boolean',
    ];

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    public function questions()
    {
        return $this->hasMany(PsychologistTestQuestion::class, 'test_id')->orderBy('order');
    }

    public function assignments()
    {
        return $this->hasMany(PsychologistTestAssignment::class, 'test_id');
    }
}
