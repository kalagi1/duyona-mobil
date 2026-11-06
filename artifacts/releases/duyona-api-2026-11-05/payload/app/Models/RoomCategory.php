<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class RoomCategory extends Model
{
    use HasFactory;

    protected $table = 'room_categories';

    protected $fillable = ['title'];

    public function tags()
    {
        return $this->hasMany(RoomTag::class, 'category_id');
    }
}
