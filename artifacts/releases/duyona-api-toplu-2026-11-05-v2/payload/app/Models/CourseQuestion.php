<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CourseQuestion extends Model
{
    use HasFactory;

    protected $fillable = [
        'course_id',
        'text',
        'question_type',
        'options',
        'correct_index',
        'order',
    ];

    protected $casts = [
        'question_type' => 'string',
        'options' => 'array',
        'correct_index' => 'integer',
        'order' => 'integer',
    ];

    public function course()
    {
        return $this->belongsTo(Course::class);
    }
}
