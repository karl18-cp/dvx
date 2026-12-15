<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('pet_park_visits', function (Blueprint $table): void {
            $table->foreignId('pet_id')->primary()->constrained('village_pets')->cascadeOnDelete();
            $table->uuid('visit');
            $table->unsignedBigInteger('seen')->index();
            $table->string('activity', 16)->default('explore');
            $table->unsignedBigInteger('started');
            $table->unsignedSmallInteger('x');
            $table->unsignedSmallInteger('y');
            $table->unsignedSmallInteger('from_x');
            $table->unsignedSmallInteger('from_y');
            $table->string('gesture', 12)->nullable();
            $table->unsignedBigInteger('recipient')->nullable();
            $table->unsignedBigInteger('sent')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('pet_park_visits');
    }
};
