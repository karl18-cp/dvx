<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('interview_scorecards', function (Blueprint $table) {
            $table->id();
            $table->foreignId('interview_appointment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('interviewer_id')->constrained('users')->restrictOnDelete();
            $table->unsignedTinyInteger('communication_score');
            $table->unsignedTinyInteger('experience_score');
            $table->unsignedTinyInteger('english_proficiency_score');
            $table->unsignedTinyInteger('technical_ability_score');
            $table->unsignedTinyInteger('cultural_fit_score');
            $table->decimal('average_score', 3, 2);
            $table->string('recommendation', 20)->index();
            $table->text('strengths')->nullable();
            $table->text('concerns')->nullable();
            $table->text('comments')->nullable();
            $table->timestamp('submitted_at');
            $table->timestamps();

            $table->unique(
                ['interview_appointment_id', 'interviewer_id'],
                'interview_scorecards_appointment_interviewer_unique',
            );
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('interview_scorecards');
    }
};
