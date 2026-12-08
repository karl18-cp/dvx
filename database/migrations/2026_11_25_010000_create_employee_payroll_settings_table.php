<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('employee_payroll_settings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('regular_rate_cents')->default(0);
            $table->unsignedBigInteger('basic_rate_cents')->default(0);
            $table->unsignedBigInteger('fixed_allowance_cents')->default(0);
            $table->unsignedBigInteger('sss_cents')->default(0);
            $table->unsignedBigInteger('philhealth_cents')->default(0);
            $table->unsignedBigInteger('pagibig_cents')->default(0);
            $table->unsignedBigInteger('withholding_tax_cents')->default(0);
            $table->unsignedBigInteger('other_deductions_cents')->default(0);
            $table->text('notes')->nullable();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('employee_payroll_settings');
    }
};
