<?php

namespace Tests\Feature;

use App\Mail\UploadedPayslipMail;
use App\Models\PayslipUpload;
use App\Models\User;
use App\Services\FileMalwareScanner;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Mail\Mailables\Attachment;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class PayslipUploadsTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_generated_draft_cannot_be_emailed_until_the_current_pdf_is_reviewed(): void
    {
        Storage::fake('local');
        Mail::fake();
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $path = 'payslip-uploads/example.draft';
        $pdfPath = 'payslip-uploads/example.pdf';
        Storage::disk('local')->put($path, '{}');
        $this->mock(\App\Services\PayslipPdfService::class)->shouldReceive('render')->once()->andReturn('%PDF-1.4');
        $upload = PayslipUpload::create(['user_id' => $employee->id, 'path' => $path, 'filename' => 'draft.pdf', 'status' => 'draft']);
        $base = '/accounting/payslip-uploads';
        $revision = hash('sha256', $path);

        $this->actingAs($admin)->post($base.'/send')->assertRedirect();
        $this->assertSame('draft', $upload->fresh()->status);
        $this->post($base.'/'.$employee->id.'/approve', compact('revision'))->assertSessionHasErrors('review');
        $this->get($base.'/'.$employee->id.'/preview?revision='.$revision)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        Storage::disk('local')->assertExists($pdfPath);
        $this->post($base.'/'.$employee->id.'/approve', compact('revision'))->assertSessionHasNoErrors();
        $this->assertSame($pdfPath, $upload->fresh()->path);
        $this->post($base.'/send')->assertRedirect();
        $this->artisan('payslips:send-uploads')->assertSuccessful();
        Mail::assertSent(UploadedPayslipMail::class, fn ($message) => $message->hasTo($employee->email));
    }

    public function test_admin_and_accounting_share_uploads_and_send_each_pdf_only_once(): void
    {
        Mail::fake();
        Storage::fake('local');
        $this->mock(FileMalwareScanner::class)->shouldReceive('scanUpload')->twice();
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $accountant = User::factory()->create(['role' => 'accounting', 'status' => 'active']);
        $employees = User::factory()->count(2)->create(['role' => 'agent', 'status' => 'active']);

        foreach ([$admin, $accountant] as $index => $uploader) {
            $employee = $employees[$index];
            $this->actingAs($uploader)->post('/accounting/payslip-uploads/'.$employee->id, [
                'pdf' => UploadedFile::fake()->createWithContent("employee-{$index}.pdf", "%PDF-1.4\nEmployee {$index}\n"),
            ])->assertSessionHasNoErrors()->assertRedirect();
        }

        $this->actingAs($employees[0])->post('/accounting/payslip-uploads/send')->assertForbidden();
        $this->actingAs($admin)->post('/accounting/payslip-uploads/send')->assertRedirect();
        Mail::assertNothingSent();

        $this->artisan('payslips:send-uploads')->assertSuccessful();
        $this->actingAs($accountant)->post('/accounting/payslip-uploads/send')->assertRedirect();
        $this->artisan('payslips:send-uploads')->assertSuccessful();

        Mail::assertSentCount(2);
        foreach ($employees as $index => $employee) {
            $upload = PayslipUpload::where('user_id', $employee->id)->firstOrFail();
            $this->assertSame('sent', $upload->status);
            Mail::assertSent(UploadedPayslipMail::class, fn ($mail) => $mail->hasTo($employee->email)
                && $mail->hasAttachment(Attachment::fromStorageDisk('local', $upload->path)
                    ->as("employee-{$index}.pdf")->withMime('application/pdf')));
        }
    }
}
