<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class UserEducation extends Model
{
    use HasFactory;

    protected $table = 'user_educations';

    protected $fillable = [
        'user_id',
        'school',
        'degree',
        'field',
        'start_year',
        'end_year',
        'is_continue',
        'diploma_path',
        'is_approved',
        'approved_at',
        'approved_by',
    ];

    protected $casts = [
        'is_continue' => 'boolean',
        'is_approved' => 'boolean',
        'approved_at' => 'datetime',
    ];

    protected $appends = [
        'diploma_url',
    ];

    public function getDiplomaUrlAttribute()
    {
        return $this->diploma_path
            ? Storage::disk('public')->url($this->diploma_path)
            : null;
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
