<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CourseExamSubmissionAnswer extends Model
{
    use HasFactory;

    protected $fillable = [
        'submission_id',
        'course_question_id',
        'answer_text',
    ];

    public function submission()
    {
        return $this->belongsTo(CourseExamSubmission::class, 'submission_id');
    }

    public function question()
    {
        return $this->belongsTo(CourseQuestion::class, 'course_question_id');
    }
}
