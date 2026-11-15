<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RecognitionDefinition extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['criteria' => 'array', 'is_automatic' => 'boolean', 'is_active' => 'boolean', 'reward_points' => 'integer'];
    }

    public function awards(): HasMany
    {
        return $this->hasMany(RecognitionAward::class);
    }
}
