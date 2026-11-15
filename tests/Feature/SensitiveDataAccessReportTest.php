<?php

namespace Tests\Feature;

use App\Models\AccountingEntry;
use App\Models\EmployeeBankAccount;
use App\Models\JobApplication;
use App\Models\SensitiveDataAccessLog;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class SensitiveDataAccessReportTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
        Storage::fake('local');
    }

    public function test_unmasked_bank_view_records_viewer_subject_network_and_no_sensitive_values(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $account = EmployeeBankAccount::create([
            'request_key' => (string) Str::uuid(), 'user_id' => $employee->id, 'party_type' => 'payee', 'bank_name' => 'Test Bank',
            'account_holder' => 'Employee Name', 'account_number' => '1234567890', 'notes' => 'Private banking note',
            'fingerprint' => hash('sha256', 'bank-account'), 'created_by' => $admin->id,
        ]);

        $this->actingAs($admin)->withServerVariables(['REMOTE_ADDR' => '10.20.30.40'])->getJson('/accounting/bank-accounts/'.$account->id)->assertOk();

        $log = SensitiveDataAccessLog::where('data_type', 'bank_information')->where('action', 'view')->firstOrFail();
        $this->assertSame($admin->id, $log->actor_id);
        $this->assertSame($employee->id, $log->subject_user_id);
        $this->assertSame($account->id, $log->target_id);
        $this->assertSame('10.20.30.40', $log->ip_address);
        $this->assertStringNotContainsString('1234567890', json_encode($log->toArray(), JSON_THROW_ON_ERROR));
        $this->assertStringNotContainsString('Private banking note', json_encode($log->toArray(), JSON_THROW_ON_ERROR));
    }

    public function test_personal_payslip_views_are_recorded_even_when_employee_views_their_own_salary(): void
    {
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $entry = AccountingEntry::create([
            'request_key' => (string) Str::uuid(), 'user_id' => $employee->id, 'created_by' => $employee->id,
            'kind' => 'payroll', 'description' => 'Salary', 'status' => 'paid', 'period_start' => '2026-10-11', 'period_end' => '2026-10-25',
            'paid_at' => '2026-10-31', 'gross_cents' => 100000, 'deduction_cents' => 10000, 'net_cents' => 90000,
        ]);

        $this->actingAs($employee)->get('/my-payslips')->assertOk();
        $this->getJson('/my-payslips/'.$entry->id)->assertOk();

        $this->assertDatabaseHas('sensitive_data_access_logs', ['actor_id' => $employee->id, 'subject_user_id' => $employee->id, 'data_type' => 'salary', 'action' => 'list']);
        $this->assertDatabaseHas('sensitive_data_access_logs', ['actor_id' => $employee->id, 'subject_user_id' => $employee->id, 'data_type' => 'salary', 'action' => 'view', 'target_id' => $entry->id]);
    }

    public function test_resume_download_is_recorded_without_copying_applicant_details(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        Storage::disk('local')->put('job-applications/resume.pdf', 'test resume');
        $application = JobApplication::create([
            'first_name' => 'Applicant', 'last_name' => 'Person', 'email' => 'applicant@example.test', 'phone' => '09123456789',
            'phone_normalized' => '9123456789', 'position' => 'Customer Service Representative', 'years_experience' => 1,
            'resume_disk' => 'local', 'resume_path' => 'job-applications/resume.pdf', 'resume_original_name' => 'resume.pdf', 'resume_mime' => 'application/pdf', 'resume_size' => 11,
        ]);

        $this->actingAs($admin)->get('/management/applicants/'.$application->id.'/resume')->assertOk();
        $log = SensitiveDataAccessLog::where('data_type', 'resume')->firstOrFail();
        $this->assertSame($application->id, $log->target_id);
        $this->assertSame('download', $log->action);
        $this->assertNull($log->subject_user_id);
        $this->assertArrayNotHasKey('email', $log->metadata ?? []);
    }

    public function test_only_authorized_admin_can_view_report_and_report_access_is_immutable_and_self_audited(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $agent = User::factory()->create(['role' => 'agent', 'status' => 'active']);

        $this->actingAs($agent)->get('/sensitive-data-access')->assertForbidden();
        $this->actingAs($admin)->get('/sensitive-data-access')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('sensitive-data-access-report')
            ->has('logs.data', 1)
            ->where('logs.data.0.data_type', 'access_report')
        );

        $log = SensitiveDataAccessLog::firstOrFail();
        $this->assertSame('report_view', $log->action);
        $this->expectException(\LogicException::class);
        $log->update(['context' => 'tampered']);
    }
}
