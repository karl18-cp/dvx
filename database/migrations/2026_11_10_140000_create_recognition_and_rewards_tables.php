<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recognition_definitions', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('category', 40)->index();
            $table->text('description');
            $table->string('icon', 40)->default('award');
            $table->string('color', 30)->default('red');
            $table->unsignedSmallInteger('reward_points')->default(0);
            $table->boolean('is_automatic')->default(false);
            $table->boolean('is_active')->default(true);
            $table->json('criteria')->nullable();
            $table->timestamps();
        });

        Schema::create('recognition_awards', function (Blueprint $table) {
            $table->id();
            $table->uuid('request_key')->unique();
            $table->foreignId('recipient_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('recognition_definition_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('campaign_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('awarded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('category', 40)->index();
            $table->string('title');
            $table->text('description');
            $table->string('icon', 40)->default('award');
            $table->string('color', 30)->default('red');
            $table->unsignedSmallInteger('reward_points')->default(0);
            $table->string('source_key')->nullable();
            $table->timestamp('awarded_at')->index();
            $table->timestamps();

            $table->unique(['recipient_id', 'source_key']);
            $table->index(['recipient_id', 'awarded_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('recognition_awards');
        Schema::dropIfExists('recognition_definitions');
    }
};
