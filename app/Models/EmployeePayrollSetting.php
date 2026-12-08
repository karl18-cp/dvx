<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EmployeePayrollSetting extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'regular_rate_cents' => 'integer',
            'basic_rate_cents' => 'integer',
            'fixed_allowance_cents' => 'integer',
            'sss_cents' => 'integer',
            'philhealth_cents' => 'integer',
            'pagibig_cents' => 'integer',
            'withholding_tax_cents' => 'integer',
            'other_deductions_cents' => 'integer',
        ];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
