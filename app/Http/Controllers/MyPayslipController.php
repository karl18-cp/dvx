<?php

namespace App\Http\Controllers;

use App\Models\AccountingEntry;
use App\Services\SensitiveDataAccessService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class MyPayslipController extends Controller
{
    private function entries(Request $request)
    {
        abort_unless($request->user()->canAccessAccount() && $request->user()->role !== 'trainee', 403);

        return AccountingEntry::where('user_id', $request->user()->id)->where('kind', 'payroll')->where('status', 'paid');
    }

    public function index(Request $request)
    {
        $data = $request->validate(['entry' => ['nullable', 'integer', 'min:1']]);
        $entries = $this->entries($request);
        $selected = isset($data['entry']) ? (clone $entries)->whereKey($data['entry'])->firstOrFail()->id : null;
        app(SensitiveDataAccessService::class)->record($request->user(), 'salary', 'list', AccountingEntry::class, $request->user(), 'My payslips');

        return Inertia::render('my-payslips', [
            'payslips' => $entries->orderByDesc('paid_at')->orderByDesc('id')->paginate(12, [
                'id', 'description', 'period_start', 'period_end', 'gross_cents', 'deduction_cents', 'net_cents', 'currency', 'paid_at',
            ]),
            'selectedEntry' => $selected,
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function show(Request $request, int $entry)
    {
        // Resolve within the current user's paid payroll, not a globally bound record.
        $record = $this->entries($request)->whereKey($entry)->firstOrFail();
        app(SensitiveDataAccessService::class)->record($request->user(), 'salary', 'view', $record, $request->user(), 'Personal payslip details');
        $snapshot = is_array($record->source_snapshot) ? $record->source_snapshot : [];
        $payroll = isset($snapshot['payroll']) && is_array($snapshot['payroll']) ? $snapshot['payroll'] : null;
        $earnings = $this->earnings($payroll['earnings'] ?? null);
        $deductions = $this->deductions($payroll['deductions'] ?? null);
        $attendance = $this->attendance(data_get($payroll, 'attendance.rows'));

        return response()->json([
            'id' => $record->id, 'description' => $record->description,
            'employee_name' => is_scalar($snapshot['employee_name'] ?? null) ? (string) $snapshot['employee_name'] : $request->user()->name,
            'employee_id' => is_scalar($snapshot['employee_id'] ?? null) ? (string) $snapshot['employee_id'] : $request->user()->username,
            'period_start' => $record->period_start->toDateString(), 'period_end' => $record->period_end->toDateString(),
            'paid_at' => $record->paid_at?->toDateString(), 'scheduled_pay_date' => is_string($payroll['pay_date'] ?? null) ? $payroll['pay_date'] : null,
            'gross_cents' => $record->gross_cents, 'deduction_cents' => $record->deduction_cents, 'net_cents' => $record->net_cents,
            'currency' => $record->currency, 'payment_method' => $record->payment_method, 'payment_reference' => $record->payment_reference,
            'earnings' => $earnings ?: null,
            'deductions' => $deductions ?: null,
            'attendance' => $attendance,
        ])->header('Cache-Control', 'private, no-store');
    }

    /** @return array<int, array{label: string, rate: string|null, hours: string|null, amount_cents: int}> */
    private function earnings(mixed $rows): array
    {
        if (! is_array($rows)) {
            return [];
        }

        return collect($rows)->filter(fn ($row) => is_array($row) && is_scalar($row['label'] ?? null) && is_numeric($row['amount_cents'] ?? null))
            ->map(fn (array $row) => [
                'label' => (string) $row['label'],
                'rate' => is_scalar($row['rate'] ?? null) ? (string) $row['rate'] : null,
                'hours' => is_scalar($row['hours'] ?? null) ? (string) $row['hours'] : null,
                'amount_cents' => (int) $row['amount_cents'],
            ])->values()->all();
    }

    /** @return array<int, array{label: string, amount_cents: int}> */
    private function deductions(mixed $rows): array
    {
        if (! is_array($rows)) {
            return [];
        }

        return collect($rows)->filter(fn ($row) => is_array($row) && is_scalar($row['label'] ?? null) && is_numeric($row['amount_cents'] ?? null))
            ->map(fn (array $row) => ['label' => (string) $row['label'], 'amount_cents' => (int) $row['amount_cents']])
            ->values()->all();
    }

    /** @return array<int, array{date: string, status: string, worked_minutes: int, leave_minutes: int, total_minutes: int}> */
    private function attendance(mixed $rows): array
    {
        if (! is_array($rows)) {
            return [];
        }

        return collect($rows)->filter(fn ($row) => is_array($row) && is_string($row['date'] ?? null) && is_scalar($row['status'] ?? null))
            ->map(fn (array $row) => [
                'date' => $row['date'], 'status' => (string) $row['status'],
                'worked_minutes' => is_numeric($row['worked_minutes'] ?? null) ? (int) $row['worked_minutes'] : 0,
                'leave_minutes' => is_numeric($row['leave_minutes'] ?? null) ? (int) $row['leave_minutes'] : 0,
                'total_minutes' => is_numeric($row['total_minutes'] ?? null) ? (int) $row['total_minutes'] : 0,
            ])->values()->all();
    }
}
