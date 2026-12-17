<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VillagePet extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['listed' => 'boolean', 'coins' => 'integer', 'bond' => 'integer', 'owned' => 'array', 'equipped' => 'array', 'claims' => 'array'];
    }

    // Remaining active play time. Water runs out a little faster than food.
    private const SECONDS_PER_POINT = ['food' => 60, 'water' => 45];

    public function needs(): array
    {
        $levels = [];
        foreach (self::SECONDS_PER_POINT as $key => $seconds) {
            $levels[$key] = (int) ceil($this->{$key.'_seconds'} / $seconds);
        }

        return $levels;
    }

    public function tickCare(bool $resume): void
    {
        $now = now()->timestamp;
        $elapsed = $now - ($this->care_seen ?? $now);
        // A missed heartbeat means the pet was away. Never charge for that gap.
        if (! $resume && $elapsed > 0 && $elapsed <= 180) {
            $this->food_seconds = max(0, $this->food_seconds - $elapsed);
            $this->water_seconds = max(0, $this->water_seconds - $elapsed);
        }
        $this->care_seen = $now;
    }

    public function replenish(string $key): void
    {
        $field = $key.'_seconds';
        $unit = self::SECONDS_PER_POINT[$key];
        $this->{$field} = min(100 * $unit, $this->{$field} + 40 * $unit);
    }

    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
