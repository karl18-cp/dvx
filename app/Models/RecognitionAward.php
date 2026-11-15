<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RecognitionAward extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['reward_points' => 'integer', 'awarded_at' => 'datetime'];
    }

    public function recipient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recipient_id');
    }

    public function definition(): BelongsTo
    {
        return $this->belongsTo(RecognitionDefinition::class, 'recognition_definition_id');
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(Campaign::class);
    }

    public function awarder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'awarded_by');
    }
}
