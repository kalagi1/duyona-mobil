<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CourseExamSubmission extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'course_id',
        'exam_type',
        'status',
        'reviewed_by',
        'reviewed_at',
        'rejection_reason',
        'certificate_id',
        'sms_sent_at',
    ];

    protected $casts = [
        'reviewed_at' => 'datetime',
        'sms_sent_at' => 'datetime',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function course()
    {
        return $this->belongsTo(Course::class);
    }

    public function answers()
    {
        return $this->hasMany(CourseExamSubmissionAnswer::class, 'submission_id')->orderBy('id');
    }

    public function reviewer()
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function certificate()
    {
        return $this->belongsTo(Certificate::class);
    }
}
