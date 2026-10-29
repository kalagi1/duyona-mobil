<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserMembership extends Model
{
    protected $table = 'user_memberships';

    protected $fillable = [
        'user_id',
        'organization',
        'role',
        'start_date',
        'end_date',
        'is_current',
    ];

    protected $casts = [
        'start_date' => 'date',
        'end_date' => 'date',
        'is_current' => 'boolean',
    ];

    /** Arayüzün beklediği sade biçim */
    public function toApi(): array
    {
        return [
            'id' => $this->id,
            'organization' => $this->organization,
            'role' => $this->role,
            'start_date' => optional($this->start_date)->toDateString(),
            'end_date' => optional($this->end_date)->toDateString(),
            'is_current' => (bool) $this->is_current,
        ];
    }

    /** Devam edenler önce, sonra başlangıca göre yeniden eskiye */
    public function scopeOrdered($query)
    {
        return $query->orderByDesc('is_current')->orderByDesc('start_date')->orderByDesc('id');
    }
}
