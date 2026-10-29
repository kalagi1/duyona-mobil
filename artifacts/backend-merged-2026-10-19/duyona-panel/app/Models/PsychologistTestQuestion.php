<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PsychologistTestQuestion extends Model
{
    use HasFactory;

    protected $fillable = [
        'test_id',
        'order',
        'text',
        'type',
        'options',
        'required',
    ];

    protected $casts = [
        'options' => 'array',
        'required' => 'boolean',
    ];

    public function test()
    {
        return $this->belongsTo(PsychologistTest::class, 'test_id');
    }
}
