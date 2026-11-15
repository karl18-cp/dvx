<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class UserNotificationPreference extends Model
{
    protected $guarded = ['id'];

    protected $attributes = [
        'email_delivery' => 'immediate',
        'quiet_hours_enabled' => false,
        'quiet_start' => '22:00:00',
        'quiet_end' => '07:00:00',
        'timezone' => 'Asia/Manila',
    ];

    protected function casts(): array
    {
        return ['quiet_hours_enabled' => 'boolean'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
