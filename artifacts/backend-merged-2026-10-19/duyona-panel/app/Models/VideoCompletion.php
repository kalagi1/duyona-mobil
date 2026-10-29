<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class VideoCompletion extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'lesson_video_id',
        'completed_at',
    ];

    protected $casts = [
        'completed_at' => 'datetime',
    ];

    public function video()
    {
        return $this->belongsTo(LessonVideo::class, 'lesson_video_id');
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
