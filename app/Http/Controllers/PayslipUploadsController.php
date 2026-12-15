<?php

namespace App\Http\Controllers;

use App\Models\PayslipUpload;
use App\Models\User;
use App\Services\AccountingService;
use App\Services\AuditLogService;
use App\Services\FileMalwareScanner;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Throwable;

class PayslipUploadsController extends Controller
{
    public function index(Request $request)
    {
        $this->authorizeAccess($request);
        $uploads = PayslipUpload::all(['id', 'user_id', 'path', 'filename', 'status', 'sent_at'])->keyBy('user_id');

        return Inertia::render('payslip-uploads', [
            'workbook' => $request->session()->get('payslip_workbook'),
            'employees' => User::where('role', '!=', 'trainee')->orderBy('name')
                ->get(['id', 'name', 'username', 'email'])
                ->map(fn (User $employee) => [
                    ...$employee->only('id', 'name', 'username', 'email'),
                    'valid_email' => (bool) filter_var($employee->email, FILTER_VALIDATE_EMAIL),
                    'upload' => ($upload = $uploads->get($employee->id))
                        ? [...$upload->only('filename', 'status', 'sent_at'), 'revision' => hash('sha256', $upload->path)]
                        : null,
                ]),
        ])->toResponse($request)->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request, User $employee, FileMalwareScanner $scanner)
    {
        $this->authorizeAccess($request);
        abort_if($employee->role === 'trainee', 404);
        $file = $request->validate(['pdf' => ['required', 'file', 'mimes:pdf', 'extensions:pdf', 'max:10240']])['pdf'];
        $scanner->scanUpload($file, 'payslip_upload', $request->user(), 'pdf');

        $disk = Storage::disk('local');
        $path = $disk->putFile('payslip-uploads', $file);
        if (! $path) {
            throw ValidationException::withMessages(['pdf' => 'The PDF could not be stored. Try again.']);
        }

        try {
            $previous = DB::transaction(function () use ($employee, $request, $file, $path) {
                User::whereKey($employee->id)->lockForUpdate()->firstOrFail();
                $upload = PayslipUpload::where('user_id', $employee->id)->lockForUpdate()->first();
                if (in_array($upload?->status, ['queued', 'sending'], true)) {
                    throw ValidationException::withMessages(['pdf' => 'This payslip is being sent. Try again once delivery finishes.']);
                }

                $previous = $upload?->path;
                $upload ??= new PayslipUpload(['user_id' => $employee->id]);
                $upload->fill([
                    'path' => $path,
                    'filename' => mb_substr(pathinfo($file->getClientOriginalName(), PATHINFO_FILENAME), 0, 200).'.pdf',
                    'status' => 'pending',
                    'queued_email' => null,
                    'sent_at' => null,
                ])->save();
                app(AuditLogService::class)->record($request->user(), 'payroll', 'Payslip PDF uploaded', $upload, subjectId: $employee->id);

                return $previous;
            });
        } catch (Throwable $exception) {
            $disk->delete($path);
            throw $exception;
        }

        if ($previous) {
            $disk->delete($previous);
        }

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Payslip uploaded for '.$employee->name.'.']);

        return back();
    }

    public function send(Request $request)
    {
        $this->authorizeAccess($request);
        $count = DB::transaction(function () use ($request) {
            $count = 0;
            $uploads = PayslipUpload::whereIn('status', ['pending', 'failed'])->with('employee');
            foreach ($uploads->lazyById() as $upload) {
                if ($upload->employee?->role === 'trainee' || ! filter_var($upload->employee?->email, FILTER_VALIDATE_EMAIL)) {
                    continue;
                }

                $queued = PayslipUpload::whereKey($upload->id)->where('path', $upload->path)
                    ->whereIn('status', ['pending', 'failed'])->update([
                        'status' => 'queued',
                        'queued_email' => $upload->employee->email,
                    ]);
                if ($queued) {
                    app(AuditLogService::class)->record($request->user(), 'payroll', 'Payslip email requested', $upload, subjectId: $upload->user_id);
                    $count++;
                }
            }

            return $count;
        }, 3);

        Inertia::flash('toast', [
            'type' => $count ? 'success' : 'warning',
            'message' => $count ? "Queued {$count} payslip email(s)." : 'No unsent payslips with valid recipient emails.',
        ]);

        return back();
    }

    protected function authorizeAccess(Request $request): void
    {
        abort_unless(in_array($request->user()->role, ['admin', 'accounting'], true), 403);
        app(AccountingService::class)->authorizePayroll($request->user());
    }
}
