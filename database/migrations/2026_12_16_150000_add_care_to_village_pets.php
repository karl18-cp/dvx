<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('village_pets', function (Blueprint $table): void {
            $table->unsignedSmallInteger('food_seconds')->default(3600);
            $table->unsignedSmallInteger('water_seconds')->default(2700);
            $table->unsignedBigInteger('care_seen')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('village_pets', function (Blueprint $table): void {
            $table->dropColumn(['food_seconds', 'water_seconds', 'care_seen']);
        });
    }
};
