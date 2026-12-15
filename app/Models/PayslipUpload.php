<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PayslipUpload extends Model
{
    protected $fillable = ['user_id', 'path', 'filename', 'status', 'queued_email', 'sent_at'];

    public function employee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
