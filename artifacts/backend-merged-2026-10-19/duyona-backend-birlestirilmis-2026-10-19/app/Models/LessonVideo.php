<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class LessonVideo extends Model
{
    use HasFactory;

    protected $fillable = [
        'lesson_id',
        'title',
        'video_path',
        'video_url',
        'duration_seconds',
        'order',
    ];

    public function lesson()
    {
        return $this->belongsTo(Lesson::class);
    }

    public function completions()
    {
        return $this->hasMany(VideoCompletion::class);
    }
}
