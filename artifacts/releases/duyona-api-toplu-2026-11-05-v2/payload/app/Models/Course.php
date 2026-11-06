<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Course extends Model
{
    use HasFactory;

    protected $fillable = [
        'title',
        'instructor',
        'instructor_image',
        'description',
        'cover_image',
        'certificate_title',
        'certificate_description',
        'is_room_training',
    ];

    protected $casts = [
        'is_room_training' => 'boolean',
    ];

    public function lessons()
    {
        return $this->hasMany(Lesson::class)->orderBy('order');
    }

    public function questions()
    {
        return $this->hasMany(CourseQuestion::class)->orderBy('order')->orderBy('id');
    }

    public function certificates()
    {
        return $this->hasMany(Certificate::class);
    }

    public function examSubmissions()
    {
        return $this->hasMany(CourseExamSubmission::class);
    }
}
