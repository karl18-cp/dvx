<?php

namespace Tests\Feature;

use App\Models\AttendanceRecord;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AttendanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_cutoff_table_rolls_up_worked_hours_and_enforces_team_scope(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'username' => 'DVX101', 'name' => 'Admin']);
        $agent = User::factory()->create(['role' => 'agent', 'username' => 'DVX102', 'name' => 'Agent']);
        $leader = User::factory()->create(['role' => 'team_leader', 'username' => 'DVX103', 'name' => 'Leader']);
        $record = $agent->attendanceRecords()->create(['attendance_date' => '2026-11-26', 'status' => 'present']);
        $record->manual_hours = ['total_minutes' => 540, 'overtime_minutes' => 60];
        $record->save();
        $url = '/attendance?view=table&month=2026-12&cutoff=mid_month';

        $this->actingAs($admin)->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('attendance-table')
            ->where('dates.0', '2026-11-26')
            ->where('dates.14', '2026-12-10')
            ->where('employees.1.employeeId', 'DVX102')
            ->where('employees.1.cells.0.minutes', 540)
            ->where('employees.1.cells.0.overtime', true)
            ->where('employees.1.cells.1.minutes', null)
            ->where('employees.1.totalMinutes', 540));
        $this->get('/attendance?view=table&month=2026-12&cutoff=month_end')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('dates.0', '2026-12-11')->where('dates.14', '2026-12-25')->where('employees.1.totalMinutes', 0));
        $this->actingAs($leader)->get($url)->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('employees', 1)->where('employees.0.employeeId', 'DVX103'));
        $this->actingAs($agent)->get($url)->assertForbidden();
    }

    public function test_employee_history_shows_imported_hours_without_punches_and_respects_access(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $agent = User::factory()->create(['role' => 'agent']);
        $leader = User::factory()->create(['role' => 'team_leader']);
        $record = $agent->attendanceRecords()->create(['attendance_date' => '2026-11-26', 'status' => 'present']);
        $record->manual_hours = ['total_minutes' => 475, 'reason' => 'Imported daily hours. Cell B3.'];
        $record->save();
        $url = route('attendance.history', ['employee' => $agent, 'from' => '2026-11-26', 'to' => '2026-12-10']);

        $this->actingAs($admin)->getJson($url)->assertOk()
            ->assertJsonCount(1, 'days')
            ->assertJsonPath('days.0.totalMinutes', 475)
            ->assertJsonPath('days.0.timeIn', null)
            ->assertJsonPath('days.0.manualReason', 'Imported daily hours. Cell B3.');
        $this->actingAs($leader)->getJson($url)->assertForbidden();
        $this->actingAs($agent)->getJson($url)->assertForbidden();
    }

    public function test_admin_can_view_database_backed_attendance(): void
    {
        $admin = User::factory()->create([
            'username' => 'DVX001',
            'role' => 'admin',
        ]);

        AttendanceRecord::query()->create([
            'user_id' => $admin->id,
            'attendance_date' => '2026-08-04',
            'status' => 'present',
            'time_in' => '2026-08-04 08:00:00',
            'time_out' => '2026-08-04 17:00:00',
        ]);

        $this->actingAs($admin)
            ->get(route('attendance', ['date' => '2026-08-04']))
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('attendance')
                ->where('attendanceDate', '2026-08-04')
                ->where('employees.0.employeeId', 'DVX001')
                ->where('employees.0.status', 'present'));
    }

    public function test_attendance_is_foreign_keyed_and_deleted_with_the_user(): void
    {
        $user = User::factory()->create(['username' => 'DVX002']);
        $record = $user->attendanceRecords()->create([
            'attendance_date' => '2026-08-04',
            'status' => 'present',
        ]);

        $this->assertTrue($record->user->is($user));

        $user->delete();

        $this->assertDatabaseMissing('attendance_records', ['id' => $record->id]);
    }

    public function test_non_admin_cannot_open_admin_attendance(): void
    {
        $employee = User::factory()->create([
            'username' => 'DVX002',
            'role' => 'agent',
        ]);

        $this->actingAs($employee)->get(route('attendance'))->assertForbidden();
    }

    public function test_admin_can_override_and_clear_employee_attendance_times(): void
    {
        $admin = User::factory()->create([
            'username' => 'DVX001',
            'role' => 'admin',
        ]);
        $employee = User::factory()->create([
            'username' => 'DVX002',
            'role' => 'agent',
        ]);

        $this->actingAs($admin)
            ->put(route('attendance.override-time', $employee), [
                'attendance_date' => '2026-08-04',
                'field' => 'time_in',
                'time' => '08:15',
            ])
            ->assertRedirect(route('attendance', ['date' => '2026-08-04']));

        $record = AttendanceRecord::query()
            ->where('user_id', $employee->id)
            ->whereDate('attendance_date', '2026-08-04')
            ->firstOrFail();

        $this->assertSame('present', $record->status);
        $this->assertSame('08:15', $record->time_in->setTimezone('Asia/Manila')->format('H:i'));

        $this->actingAs($admin)
            ->put(route('attendance.override-time', $employee), [
                'attendance_date' => '2026-08-04',
                'field' => 'time_in',
                'time' => null,
            ])
            ->assertRedirect(route('attendance', ['date' => '2026-08-04']));

        $this->assertNull($record->fresh()->time_in);
    }

    public function test_non_admin_cannot_override_attendance_times(): void
    {
        $employee = User::factory()->create([
            'username' => 'DVX002',
            'role' => 'agent',
        ]);

        $this->actingAs($employee)
            ->put(route('attendance.override-time', $employee), [
                'attendance_date' => '2026-08-04',
                'field' => 'time_in',
                'time' => '08:00',
            ])
            ->assertForbidden();

        $this->assertDatabaseCount('attendance_records', 0);
    }
}
