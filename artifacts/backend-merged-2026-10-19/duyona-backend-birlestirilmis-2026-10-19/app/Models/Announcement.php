<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Announcement extends Model
{
    use HasFactory;

    protected $fillable = [
        'title',
        'content',
        'target',
        'priority',
        'created_by',
        'views_count',
    ];

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
