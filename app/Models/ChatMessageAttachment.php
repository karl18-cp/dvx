<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;

#[Fillable(['message_id', 'type', 'disk', 'path', 'original_name', 'mime_type', 'size_bytes'])]
class ChatMessageAttachment extends Model
{
    public function message()
    {
        return $this->belongsTo(ChatMessage::class, 'message_id');
    }
}
