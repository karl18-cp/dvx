<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('user_notification_preferences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('email_delivery', 24)->default('immediate');
            $table->boolean('quiet_hours_enabled')->default(false);
            $table->time('quiet_start')->default('22:00:00');
            $table->time('quiet_end')->default('07:00:00');
            $table->string('timezone', 60)->default('Asia/Manila');
            $table->timestamps();
        });

        Schema::table('workplace_email_deliveries', function (Blueprint $table) {
            $table->timestamp('not_before')->nullable()->after('payload')->index();
        });
    }

    public function down(): void
    {
        Schema::table('workplace_email_deliveries', function (Blueprint $table) {
            $table->dropIndex(['not_before']);
            $table->dropColumn('not_before');
        });
        Schema::dropIfExists('user_notification_preferences');
    }
};
