<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('help_desk_tickets', function (Blueprint $table) {
            $table->id();
            $table->uuid('request_key')->unique();
            $table->string('ticket_number')->nullable()->unique();
            $table->foreignId('requester_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $table->string('category', 30)->index();
            $table->string('priority', 20)->index();
            $table->string('status', 30)->default('open')->index();
            $table->string('subject');
            $table->text('description');
            $table->text('resolution_summary')->nullable();
            $table->timestamp('service_due_at')->index();
            $table->timestamp('first_response_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();

            $table->index(['category', 'status', 'service_due_at']);
            $table->index(['requester_id', 'created_at']);
        });

        Schema::create('help_desk_replies', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ticket_id')->constrained('help_desk_tickets')->cascadeOnDelete();
            $table->foreignId('author_id')->constrained('users')->cascadeOnDelete();
            $table->text('message');
            $table->boolean('is_internal')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('help_desk_replies');
        Schema::dropIfExists('help_desk_tickets');
    }
};
