<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InterviewScorecard extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'communication_score' => 'integer',
            'experience_score' => 'integer',
            'english_proficiency_score' => 'integer',
            'technical_ability_score' => 'integer',
            'cultural_fit_score' => 'integer',
            'average_score' => 'decimal:2',
            'submitted_at' => 'datetime',
        ];
    }

    public function appointment(): BelongsTo
    {
        return $this->belongsTo(InterviewAppointment::class, 'interview_appointment_id');
    }

    public function interviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'interviewer_id');
    }
}
