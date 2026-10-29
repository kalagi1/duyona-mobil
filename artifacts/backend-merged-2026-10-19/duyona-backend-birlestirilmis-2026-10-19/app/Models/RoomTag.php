<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomTag extends Model
{
    use HasFactory;

    protected $table = 'room_tags';

    protected $fillable = ['title', 'category_id'];

    public function category()
    {
        return $this->belongsTo(RoomCategory::class, 'category_id');
    }
}
