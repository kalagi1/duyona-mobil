<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AgreementAcceptance extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'agreement_key',
        'agreement_title',
        'agreement_version',
        'context_type',
        'context_id',
        'accepted_at',
        'payload',
        'rendered_content',
        'ip_address',
        'user_agent',
    ];

    protected function casts(): array
    {
        return [
            'accepted_at' => 'datetime',
            'payload' => 'array',
        ];
    }
}
