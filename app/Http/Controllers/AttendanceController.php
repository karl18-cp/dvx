<?php

namespace App\Http\Controllers;

use App\Models\AttendanceRecord;
use App\Models\User;
use App\Services\AttendanceScheduleService;
use App\Services\AuditLogService;
use App\Services\PayrollAttendanceService;
use App\Services\TeamLeaderWorkspaceService;
use App\Services\RolePermissionService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AttendanceController extends Controller
{
    public function index(Request $request, AttendanceScheduleService $schedules): Response
    {
        $actor = $request->user()->fresh();
        abort_unless(app(RolePermissionService::class)->can($actor, 'attendance.view'), 403);
        if ($request->query('view') === 'table') {
            return $this->cutoffTable($request, $actor, $schedules);
        }

        $teamLeader = $actor->role === 'team_leader';
        $canEditAttendance = app(RolePermissionService::class)->can($actor, 'attendance.edit');
        $ownRecords = $teamLeader && $request->input('scope') === 'mine';
        $visibleIds = $teamLeader ? ($ownRecords ? [$actor->id] : app(TeamLeaderWorkspaceService::class)->members($actor)->pluck('users.id')->push($actor->id)->unique()->all()) : null;

        $request->validate(['date' => ['nullable', 'date_format:Y-m-d']]);
        $date = $request->input('date') ?? now(config('attendance.timezone'))->toDateString();
        $records = AttendanceRecord::query()
            ->when($teamLeader, fn ($q) => $q->whereIn('user_id', $visibleIds))
            ->whereDate('attendance_date', $date)
            ->get()
            ->keyBy('user_id');

        $employees = User::query()
            ->when($teamLeader, fn ($q) => $q->whereIn('id', $visibleIds))
            ->with([
                'campaignSchedule.days',
                'overtimeRequests' => fn ($query) => $query->where('status', 'approved')->whereDate('request_date', $date),
                'undertimeRequests' => fn ($query) => $query->where('status', 'approved')->whereDate('request_date', $date),
                'leaveRequests' => fn ($query) => $query->where('status', 'approved')->whereDate('start_date', '<=', $date)->whereDate('end_date', '>=', $date),
            ])
            ->whereNotNull('username')
            ->orderBy('username')
            ->get()
            ->map(function (User $user) use ($records, $schedules, $date, $actor, $canEditAttendance): array {
                /** @var AttendanceRecord|null $record */
                $record = $schedules->calculate($user, $date, $records->get($user->id));
                $schedule = $record->schedule_snapshot;

                return [
                    'id' => $user->id,
                    'manualHours' => $record->manual_hours,
                    'canEdit' => $canEditAttendance && ($actor->role !== 'team_leader' || (in_array($user->role, ['agent', 'trainee'], true) && $user->id !== $actor->id)),
                    'employeeId' => $user->username,
                    'name' => $user->name,
                    'avatar' => $user->avatar,
                    'position' => $this->positionLabel($user->role),
                    'team' => $user->team,
                    'status' => $record?->status ?? ($schedule['rest_day'] ? 'rest_day' : 'not_recorded'),
                    'schedule' => $schedule,
                    'approvals' => $record->approval_snapshot,
                    'totalMinutes' => $record->total_minutes,
                    'workedMinutes' => $record->worked_minutes,
                    'leaveMinutes' => $record->leave_minutes,
                    'actualTimes' => collect(['time_in', 'lunch_out', 'lunch_in', 'time_out'])->mapWithKeys(fn ($field) => [$field => $record?->getAttribute('actual_'.$field)?->toISOString()]),
                    'timeIn' => $record?->time_in?->toISOString(),
                    'lunchOut' => $record?->lunch_out?->toISOString(),
                    'lunchIn' => $record?->lunch_in?->toISOString(),
                    'timeOut' => $record?->time_out?->toISOString(),
                ];
            });

        return Inertia::render('attendance', [
            'canOverride' => $canEditAttendance,
            'isTeamLeader' => $teamLeader,
            'attendanceScope' => $ownRecords ? 'mine' : 'team',
            'attendanceDate' => $date,
            'employees' => $employees,
        ]);
    }

    private function cutoffTable(Request $request, User $actor, AttendanceScheduleService $schedules): Response
    {
        $data = $request->validate([
            'month' => ['nullable', 'date_format:Y-m'],
            'cutoff' => ['nullable', Rule::in(['mid_month', 'month_end'])],
        ]);
        $today = CarbonImmutable::now(config('attendance.timezone'));
        $cutoff = $data['cutoff'] ?? ($today->day > 10 && $today->day <= 25 ? 'mid_month' : 'month_end');
        $month = $data['month'] ?? ($today->day <= 10 ? $today->subMonthNoOverflow() : $today)->format('Y-m');
        $period = app(PayrollAttendanceService::class)->period(['pay_month' => $month, 'payout' => $cutoff]);
        $start = $period['period_start'];
        $end = $period['period_end'];
        $dates = [];
        for ($day = CarbonImmutable::parse($start); $day->toDateString() <= $end; $day = $day->addDay()) {
            $dates[] = $day->toDateString();
        }

        $employees = User::query()->whereNotNull('username')
            ->when($actor->role === 'team_leader', function ($query) use ($actor) {
                $ids = app(TeamLeaderWorkspaceService::class)->members($actor)->pluck('users.id')->push($actor->id);
                $query->whereIn('id', $ids);
            })
            ->with([
                'campaignSchedule.days',
                'attendanceRecords' => fn ($query) => $query->whereBetween('attendance_date', [$start, $end]),
                'overtimeRequests' => fn ($query) => $query->where('status', 'approved')->whereBetween('request_date', [$start, $end]),
                'undertimeRequests' => fn ($query) => $query->where('status', 'approved')->whereBetween('request_date', [$start, $end]),
                'leaveRequests' => fn ($query) => $query->where('status', 'approved')->whereDate('start_date', '<=', $end)->whereDate('end_date', '>=', $start),
            ])
            ->orderBy('name')->orderBy('id')->get()->map(function (User $employee) use ($dates, $schedules): array {
                $records = $employee->attendanceRecords->keyBy(fn (AttendanceRecord $record) => $record->attendance_date->toDateString());
                $total = 0;
                $cells = [];
                foreach ($dates as $date) {
                    $stored = $records->get($date);
                    $status = $stored?->status;
                    $record = $schedules->calculate($employee, $date, $stored);
                    $status = $record->status === 'not_recorded' && in_array($status, ['absent', 'ncns', 'suspended', 'floating', 'rest_day'], true)
                        ? $status : $record->status;
                    $total += $record->worked_minutes ?? 0;
                    $cells[] = [
                        'minutes' => $record->worked_minutes,
                        'status' => $status,
                        'paidLeave' => $record->leave_minutes > 0,
                        'overtime' => ($record->manual_hours['overtime_minutes'] ?? 0) > 0 || ($record->worked_minutes > 0 && $record->approval_snapshot['overtime'] !== null),
                        'undertime' => $record->approval_snapshot['undertime'] !== null,
                    ];
                }

                return ['id' => $employee->id, 'name' => $employee->name, 'employeeId' => $employee->username, 'cells' => $cells, 'totalMinutes' => $total];
            });

        return Inertia::render('attendance-table', compact('employees', 'month', 'cutoff', 'dates'));
    }

    public function history(Request $request, User $employee, AttendanceScheduleService $schedules): JsonResponse
    {
        $actor = $request->user()->fresh();
        abort_unless(app(RolePermissionService::class)->can($actor, 'attendance.view'), 403);
        abort_if($actor->role === 'team_leader' && $actor->id !== $employee->id
            && ! app(TeamLeaderWorkspaceService::class)->members($actor)->whereKey($employee->id)->exists(), 403);

        $data = $request->validate([
            'from' => ['required', 'date_format:Y-m-d'],
            'to' => ['required', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $start = CarbonImmutable::parse($data['from']);
        $end = CarbonImmutable::parse($data['to']);
        if ($start->diffInDays($end) > 92) {
            throw ValidationException::withMessages(['to' => 'Choose a range of 93 days or fewer.']);
        }

        $employee->load(['campaignSchedule.days', 'overtimeRequests', 'undertimeRequests', 'leaveRequests']);
        $records = AttendanceRecord::where('user_id', $employee->id)
            ->whereBetween('attendance_date', [$data['from'], $data['to']])
            ->get()->keyBy(fn (AttendanceRecord $record) => $record->attendance_date->toDateString());
        $days = [];
        for ($day = $end; $day->gte($start); $day = $day->subDay()) {
            $date = $day->toDateString();
            $record = $schedules->calculate($employee, $date, $records->get($date));
            if (! $record->exists && $record->status !== 'on_leave') {
                continue;
            }
            $days[] = [
                'date' => $date,
                'status' => $record->status ?? 'not_recorded',
                'timeIn' => $record->time_in?->toISOString(),
                'timeOut' => $record->time_out?->toISOString(),
                'totalMinutes' => $record->total_minutes,
                'manualReason' => $record->manual_hours['reason'] ?? null,
            ];
        }

        return response()->json(['days' => $days])->header('Cache-Control', 'private, no-store');
    }

    public function overrideTime(Request $request, User $employee, AttendanceScheduleService $schedules): RedirectResponse
    {
        $actor = $request->user()->fresh();
        abort_unless(app(RolePermissionService::class)->can($actor, 'attendance.edit') && ($actor->role !== 'team_leader' || app(TeamLeaderWorkspaceService::class)->members($actor)->whereKey($employee->id)->exists()), 403);

        $data = $request->validate([
            'attendance_date' => ['required', 'date_format:Y-m-d'],
            'time_date' => ['nullable', 'date_format:Y-m-d'],
            'field' => ['required', Rule::in(['time_in', 'lunch_out', 'lunch_in', 'time_out'])],
            'time' => ['present', 'nullable', 'date_format:H:i'],
        ]);

        DB::transaction(function () use ($employee, $data, $schedules, $actor): void {
            User::whereKey($employee->id)->lockForUpdate()->firstOrFail();
            $before = AttendanceRecord::where('user_id', $employee->id)->whereDate('attendance_date', $data['attendance_date'])->first()?->toArray();
            $existing = AttendanceRecord::where('user_id', $employee->id)->whereDate('attendance_date', $data['attendance_date'])->first();
            if ($existing) {
                $existing->manual_hours = null;
                $existing->save();
            }
            $schedules->record($employee, $data['attendance_date'], $data['field'], $data['time'], $data['time_date'] ?? null);
            $after = AttendanceRecord::where('user_id', $employee->id)->whereDate('attendance_date', $data['attendance_date'])->first()?->toArray();
            app(AuditLogService::class)->record($actor, 'attendance', 'Attendance time corrected', $employee, metadata: ['field' => $data['field'], 'date' => $data['attendance_date'], 'before' => $before, 'after' => $after], subjectId: $employee->id);
        });

        return to_route('attendance', ['date' => $data['attendance_date']])
            ->with('status', 'Attendance time updated successfully.');
    }

    public function overrideHours(Request $request, User $employee, AttendanceScheduleService $schedules): RedirectResponse
    {
        $actor = $request->user()->fresh();
        abort_unless(app(RolePermissionService::class)->can($actor, 'attendance.edit') && ($actor->role !== 'team_leader' || app(TeamLeaderWorkspaceService::class)->members($actor)->whereKey($employee->id)->exists()), 403);
        $data = $request->validate([
            'attendance_date' => ['required', 'date_format:Y-m-d'], 'clear' => ['required', 'boolean'],
            'total_hours' => ['required_if:clear,false', 'nullable', 'numeric', 'between:0,24'],
            'overtime_hours' => ['required_if:clear,false', 'nullable', 'numeric', 'between:0,24'],
            'night_hours' => ['required_if:clear,false', 'nullable', 'numeric', 'between:0,24'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ]);
        DB::transaction(function () use ($employee, $data, $schedules, $actor): void {
            $employee = User::whereKey($employee->id)->lockForUpdate()->firstOrFail();
            $record = AttendanceRecord::where('user_id', $employee->id)->whereDate('attendance_date', $data['attendance_date'])->first();
            $before = $record?->toArray();
            $record = $schedules->calculate($employee, $data['attendance_date'], $record);
            if ($data['clear']) {
                $record->manual_hours = null;
            } else {
                $total = (int) round((float) $data['total_hours'] * 60);
                $ot = (int) round((float) $data['overtime_hours'] * 60);
                $night = (int) round((float) $data['night_hours'] * 60);
                if ($ot > $total || $night > $total) {
                    throw ValidationException::withMessages(['total_hours' => 'Overtime and night hours are portions of total hours and cannot exceed it.']);
                }
                if ($record->approval_snapshot['leave'] && ($ot || $night || (! $record->approval_snapshot['leave']['paid'] && $total))) {
                    throw ValidationException::withMessages(['total_hours' => 'Leave cannot have worked overtime or night hours; unpaid leave has zero credited hours.']);
                }
                $record->manual_hours = ['total_minutes' => $total, 'overtime_minutes' => $ot, 'night_minutes' => $night, 'reason' => $data['reason'], 'actor_id' => $actor->id, 'updated_at' => now()->toISOString()];
            }
            $schedules->calculate($employee, $data['attendance_date'], $record)->save();
            app(AuditLogService::class)->record($actor, 'attendance', $data['clear'] ? 'Attendance manual hours removed' : 'Attendance manual hours corrected', $employee, metadata: ['date' => $data['attendance_date'], 'reason' => $data['reason'], 'before' => $before, 'after' => $record->toArray()], subjectId: $employee->id);
        });

        return to_route('attendance', ['date' => $data['attendance_date']])->with('status', 'Attendance hours updated. Payroll will use the corrected attendance.');
    }

    private function positionLabel(string $role): string
    {
        return match ($role) {
            'admin' => 'Admin',
            'team_leader' => 'Team Leader',
            'agent' => 'Agent',
            'it_admin' => 'IT Admin',
            'it_support' => 'IT Support',
            'it_developer' => 'IT Developer',
            default => ucwords(str_replace('_', ' ', $role)),
        };
    }
}
