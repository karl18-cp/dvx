<?php

namespace App\Console\Commands;

use App\Mail\UploadedPayslipMail;
use App\Models\PayslipUpload;
use App\Services\AuditLogService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Throwable;

class SendUploadedPayslips extends Command
{
    protected $signature = 'payslips:send-uploads';

    protected $description = 'Deliver approved employee payslip uploads';

    public function handle(): void
    {
        PayslipUpload::where('status', 'sending')->where('updated_at', '<', now()->subMinutes(15))
            ->update(['status' => 'interrupted']);

        $uploads = PayslipUpload::where('status', 'queued')->orderBy('id')->limit(10)->get();
        foreach ($uploads as $upload) {
            if (! PayslipUpload::whereKey($upload->id)->where('status', 'queued')->update(['status' => 'sending'])) {
                continue;
            }

            $upload->refresh();

            try {
                $employee = $upload->employee;
                if ($employee?->role === 'trainee' || ! filter_var($employee?->email, FILTER_VALIDATE_EMAIL)
                    || $employee->email !== $upload->queued_email || ! Storage::disk('local')->exists($upload->path)) {
                    $upload->update(['status' => 'failed']);
                    continue;
                }

                Mail::to($upload->queued_email)->send(new UploadedPayslipMail($employee->name, $upload->path, $upload->filename));
            } catch (Throwable $exception) {
                $upload->update(['status' => 'failed']);
                $this->error('Payslip delivery failed for upload #'.$upload->id.' ('.class_basename($exception).').');
                continue;
            }

            $upload->update(['status' => 'sent', 'sent_at' => now()]);
            app(AuditLogService::class)->record(null, 'payroll', 'Uploaded payslip emailed', $upload, subjectId: $upload->user_id);
        }
    }
}
