<?php

namespace App\Http\Controllers;

use App\Models\AccountingEntry;
use App\Models\PayslipUpload;
use App\Models\User;
use App\Services\AuditLogService;
use App\Services\FileMalwareScanner;
use App\Services\PayslipPdfService;
use App\Services\PayslipWorkbook;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Throwable;

class PayslipWorkbookController extends PayslipUploadsController
{
    public function upload(Request $request, FileMalwareScanner $scanner, PayslipWorkbook $reader)
    {
        $this->authorizeAccess($request);
        $file = $request->validate(['workbook' => ['required', 'file', 'mimes:xlsx,csv,txt', 'extensions:xlsx,csv', 'max:10240']])['workbook'];
        $csv = strtolower($file->getClientOriginalExtension()) === 'csv';
        $scanner->scanUpload($file, 'payslip_workbook', $request->user(), 'workbook');
        $sheets = $reader->sheets($file->getRealPath(), csv: $csv);
        if (! $sheets) {
            $this->invalid('workbook', 'No supported payroll cutoff worksheets were found.');
        }
        $disk = Storage::disk('local');
        $path = $disk->putFile('payslip-workbooks', $file);
        if (! $path) {
            $this->invalid('workbook', 'The workbook could not be stored.');
        }
        if ($previous = $request->session()->get('payslip_workbook_path')) {
            $disk->delete($previous);
        }
        $request->session()->put('payslip_workbook_path', $path);
        $request->session()->put('payslip_workbook_csv', $csv);
        $request->session()->put('payslip_workbook', ['sheets' => $sheets, 'sheet' => null, 'rows' => []]);

        return back();
    }

    public function worksheet(Request $request, PayslipWorkbook $reader)
    {
        $this->authorizeAccess($request);
        $sheet = $this->sheet($request, $reader);
        $names = User::where('role', '!=', 'trainee')->get(['id', 'name'])
            ->groupBy(fn ($employee) => $this->nameKey($employee->name));
        $rows = [];
        foreach ($sheet['rows'] as $number => $row) {
            $matches = $names->get($this->nameKey($row['name']));
            $rows[] = [
                'number' => $number, 'name' => $row['name'], 'net' => $row['net'] ?? null,
                'gross' => $row['gross'] ?? null,
                'error' => $row['error'] ?? null,
                'employee_id' => $matches?->count() === 1 ? $matches->first()->id : null,
            ];
        }
        $state = $request->session()->get('payslip_workbook');
        $request->session()->put('payslip_workbook', [...$state, 'sheet' => $sheet['name'], 'rows' => $rows]);

        return back();
    }

    public function generate(Request $request, PayslipWorkbook $reader, PayslipPdfService $pdf)
    {
        $this->authorizeAccess($request);
        $validated = $request->validate([
            'matches' => ['required', 'array', 'min:1', 'max:200'],
            'matches.*' => ['required', 'integer', 'distinct'],
            'exclude_deductions' => ['sometimes', 'boolean'],
        ]);
        $matches = $validated['matches'];
        $excludeDeductions = $request->boolean('exclude_deductions');
        $sheet = $this->sheet($request, $reader);
        $employees = User::where('role', '!=', 'trainee')->whereKey(array_values($matches))->get()->keyBy('id');
        $disk = Storage::disk('local');
        $staged = [];
        try {
            foreach ($matches as $number => $id) {
                $employee = $employees->get($id);
                $row = $sheet['rows'][$number] ?? null;
                if (! $employee || ! $row || isset($row['error'])) {
                    $this->invalid('matches', 'One of the selected payroll rows or employee accounts is invalid.');
                }
                $entry = new AccountingEntry([
                    'user_id' => $id, 'period_start' => $sheet['periodStart'], 'period_end' => $sheet['periodEnd'],
                    'gross_cents' => $row['gross'],
                    'deduction_cents' => $excludeDeductions ? 0 : $row['deduction'],
                    'net_cents' => $excludeDeductions ? $row['gross'] : $row['net'],
                    'payment_reference' => 'DVX-WB-'.$sheet['payDate'].'-'.$employee->username,
                    'source_snapshot' => [
                        'employee_name' => $row['name'], 'position' => $row['position'],
                        'payroll' => [
                            'pay_date' => $sheet['payDate'], 'earnings' => $row['earnings'],
                            'deductions' => $excludeDeductions
                                ? [['label' => 'No deductions for this cutoff', 'amount_cents' => 0]]
                                : $row['deductions'],
                        ],
                    ],
                ]);
                $entry->setRelation('employee', $employee);
                $path = 'payslip-uploads/'.Str::uuid().'.draft';
                if (! $disk->put($path, json_encode($entry->getAttributes(), JSON_THROW_ON_ERROR))) {
                    $this->invalid('matches', 'A payslip draft could not be stored.');
                }
                $staged[$id] = ['path' => $path, 'filename' => $pdf->filename($entry)];
            }
            ksort($staged);
            $previous = DB::transaction(function () use ($request, $staged, $excludeDeductions) {
                $old = [];
                foreach ($staged as $id => $file) {
                    User::whereKey($id)->lockForUpdate()->firstOrFail();
                    $upload = PayslipUpload::where('user_id', $id)->lockForUpdate()->first() ?? new PayslipUpload(['user_id' => $id]);
                    if (in_array($upload->status, ['queued', 'sending', 'interrupted'], true)
                        || ($upload->status === 'sent' && $upload->filename === $file['filename'])) {
                        $this->invalid('matches', 'An employee has an active or unconfirmed delivery, or already received this cutoff. Exclude that row before retrying.');
                    }
                    if ($upload->path) {
                        $old[] = $upload->path;
                    }
                    $upload->fill([...$file, 'status' => 'draft', 'sent_at' => null, 'queued_email' => null])->save();
                    app(AuditLogService::class)->record($request->user(), 'payroll', 'Workbook payslip generated', $upload,
                        metadata: ['exclude_deductions' => $excludeDeductions], subjectId: $id);
                }
                return $old;
            }, 3);
        } catch (Throwable $exception) {
            $disk->delete(array_column($staged, 'path'));
            throw $exception;
        }
        foreach ($previous as $oldPath) {
            $disk->delete($oldPath);
            if (str_ends_with($oldPath, '.draft')) {
                $disk->delete(substr($oldPath, 0, -6).'.pdf');
            }
        }
        Inertia::flash('toast', ['type' => 'success', 'message' => count($staged).' drafts saved. Open Preview PDF beside each employee to review and approve.']);
        $request->session()->forget('payslip_workbook');
        $request->session()->forget('payslip_workbook_csv');
        if ($path = $request->session()->pull('payslip_workbook_path')) {
            $disk->delete($path);
        }

        return back();
    }

    public function preview(Request $request, User $employee, PayslipPdfService $pdf)
    {
        $this->authorizeAccess($request);
        $upload = PayslipUpload::where('user_id', $employee->id)->firstOrFail();
        $revision = hash('sha256', $upload->path);
        abort_unless($request->query('revision') === $revision, 409, 'The payslip changed. Refresh the page and reopen it.');
        $disk = Storage::disk('local');
        abort_unless($disk->exists($upload->path), 404);
        $pdfPath = $this->pdfPath($upload);
        if ($pdfPath !== $upload->path && ! $disk->exists($pdfPath)) {
            Cache::lock('payslip-preview:'.$revision, 60)->block(5, function () use ($disk, $upload, $pdfPath, $employee, $pdf) {
                if ($disk->exists($pdfPath)) {
                    return;
                }
                abort_unless($disk->exists($upload->path), 409, 'The payslip changed. Reopen it.');
                $attributes = json_decode($disk->get($upload->path), true, 512, JSON_THROW_ON_ERROR);
                $entry = (new AccountingEntry)->setRawAttributes($attributes)->setRelation('employee', $employee);
                $temporary = 'payslip-uploads/'.Str::uuid().'.tmp';
                try {
                    if (! $disk->put($temporary, $pdf->render($entry)) || ! $disk->move($temporary, $pdfPath)) {
                        abort(500, 'The preview could not be generated. Please try again.');
                    }
                } finally {
                    $disk->delete($temporary);
                }
            });
        }
        if (! PayslipUpload::whereKey($upload->id)->where('path', $upload->path)->exists()) {
            abort(409, 'The payslip changed. Refresh the page and reopen it.');
        }
        $request->session()->put('reviewed_payslip_'.$employee->id, $revision);
        app(AuditLogService::class)->record($request->user(), 'payroll', 'Payslip PDF previewed', $upload, subjectId: $employee->id);

        return $disk->response($pdfPath, 'payslip.pdf', [
            'Content-Type' => 'application/pdf', 'Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function approve(Request $request, User $employee)
    {
        $this->authorizeAccess($request);
        $revision = $request->validate(['revision' => ['required', 'string', 'size:64']])['revision'];
        DB::transaction(function () use ($request, $employee, $revision) {
            $upload = PayslipUpload::where('user_id', $employee->id)->lockForUpdate()->firstOrFail();
            if ($upload->status !== 'draft' || ! hash_equals(hash('sha256', $upload->path), $revision)
                || $request->session()->get('reviewed_payslip_'.$employee->id) !== $revision) {
                $this->invalid('review', 'The draft changed. Reopen the PDF and review it again.');
            }
            $pdfPath = $this->pdfPath($upload);
            abort_unless(Storage::disk('local')->exists($pdfPath), 409, 'Open the PDF before approving it.');
            $draft = $upload->path;
            $upload->update(['status' => 'pending', 'path' => $pdfPath]);
            if ($draft !== $pdfPath) {
                DB::afterCommit(fn () => Storage::disk('local')->delete($draft));
            }
            app(AuditLogService::class)->record($request->user(), 'payroll', 'Workbook payslip approved', $upload, subjectId: $employee->id);
        });

        return back();
    }

    private function pdfPath(PayslipUpload $upload): string
    {
        return str_ends_with($upload->path, '.draft') ? substr($upload->path, 0, -6).'.pdf' : $upload->path;
    }

    private function sheet(Request $request, PayslipWorkbook $reader): array
    {
        $name = $request->validate(['sheet' => ['required', 'string', 'max:31']])['sheet'];
        $path = $request->session()->get('payslip_workbook_path');
        $disk = Storage::disk('local');
        $result = $path && $disk->exists($path)
            ? $reader->sheets($disk->path($path), $name, (bool) $request->session()->get('payslip_workbook_csv'))
            : [];
        if (! isset($result['rows'])) {
            $this->invalid('sheet', 'Upload the workbook and select a supported payroll worksheet.');
        }

        return $result;
    }

    private function nameKey(string $name): string
    {
        $parts = preg_split('/[^a-z0-9]+/', strtolower(Str::ascii($name)), -1, PREG_SPLIT_NO_EMPTY);
        sort($parts);

        return implode(' ', $parts);
    }

    private function invalid(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
