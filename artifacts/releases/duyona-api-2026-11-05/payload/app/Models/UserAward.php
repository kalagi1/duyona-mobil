<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserAward extends Model
{
    protected $table = 'user_awards';

    protected $fillable = [
        'user_id',
        'title',
        'issuer',
        'awarded_at',
        'description',
    ];

    protected $casts = [
        'awarded_at' => 'date',
    ];

    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'issuer' => $this->issuer,
            'awarded_at' => optional($this->awarded_at)->toDateString(),
            'description' => $this->description,
        ];
    }

    public function scopeOrdered($query)
    {
        return $query->orderByDesc('awarded_at')->orderByDesc('id');
    }
}
