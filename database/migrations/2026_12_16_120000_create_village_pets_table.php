<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('village_pets', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('name', 24);
            $table->string('species', 32);
            $table->boolean('listed')->default(false)->index();
            $table->unsignedInteger('coins')->default(0);
            $table->unsignedInteger('bond')->default(0);
            $table->json('owned');
            $table->json('equipped');
            $table->json('claims');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('village_pets');
    }
};
