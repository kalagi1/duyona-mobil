<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PsychologistTestAssignment extends Model
{
    use HasFactory;

    protected $fillable = [
        'test_id',
        'psychologist_id',
        'client_user_id',
        'message',
        'due_date',
        'status',
        'assigned_at',
        'completed_at',
    ];

    protected $casts = [
        'due_date' => 'date',
        'assigned_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    public function test()
    {
        return $this->belongsTo(PsychologistTest::class, 'test_id');
    }

    public function psychologist()
    {
        return $this->belongsTo(User::class, 'psychologist_id');
    }

    public function client()
    {
        return $this->belongsTo(User::class, 'client_user_id');
    }

    public function response()
    {
        return $this->hasOne(PsychologistTestResponse::class, 'assignment_id');
    }
}
