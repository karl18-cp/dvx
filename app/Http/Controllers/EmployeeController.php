<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreEmployeeRequest;
use App\Http\Requests\UpdateEmployeeRequest;
use App\Models\Campaign;
use App\Models\User;
use App\Services\AccountStatusService;
use App\Services\EmployeeNumberService;
use App\Services\EmployeeRoleService;
use App\Services\EmployeeWelcomeService;
use App\Services\RolePermissionService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class EmployeeController extends Controller
{
    public function index(Request $request): Response
    {
        $permissions = app(RolePermissionService::class);
        $canCreateEmployees = $permissions->can($request->user(), 'employees.create');
        $canManageEmployees = $permissions->can($request->user(), 'employees.manage');
        abort_unless($permissions->can($request->user(), 'employees.view') || $canCreateEmployees, 403);
        $employees = User::query()
            ->with(['personalInformation', 'governmentDetails', 'campaignSchedule:id,name'])
            ->whereNotNull('username')
            ->orderBy('username')
            ->get()
            ->map(fn (User $user): array => [
                'id' => $user->id,
                'employeeId' => $user->username,
                'name' => $user->name,
                'avatar' => $user->avatar,
                'email' => $user->email,
                'position' => $this->positionLabel($user->role),
                'status' => $user->status,
                'team' => $user->team,
                'schedule' => $user->campaignSchedule?->name ?? $user->schedule,
                'personalInformation' => $user->personalInformation ? [
                    'email' => $user->personalInformation->email,
                    'birthDate' => $user->personalInformation->birth_date->toDateString(),
                    'startDate' => $user->personalInformation->start_date->toDateString(),
                    'gender' => $user->personalInformation->gender,
                    'civilStatus' => $user->personalInformation->civil_status,
                    'phone' => $user->personalInformation->phone,
                    'address' => $user->personalInformation->address,
                    'emergencyName' => $user->personalInformation->emergency_contact_name,
                    'emergencyRelationship' => $user->personalInformation->emergency_contact_relationship,
                    'emergencyPhone' => $user->personalInformation->emergency_contact_phone,
                    'emergencyAddress' => $user->personalInformation->emergency_contact_address,
                    'sssNumber' => $user->governmentDetails?->sss_number,
                    'philhealthNumber' => $user->governmentDetails?->philhealth_number,
                    'pagibigNumber' => $user->governmentDetails?->pagibig_number,
                ] : null,
            ]);

        return Inertia::render('employees', [
            'trainingCampaigns' => Campaign::where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'createTrainee' => $canCreateEmployees && $request->query('create') === 'trainee',
            'nextEmployeeId' => app(EmployeeNumberService::class)->next(),
            'nextTraineeId' => app(EmployeeNumberService::class)->next(trainee: true),
            'canCreateEmployees' => $canCreateEmployees,
            'canManageEmployees' => $canManageEmployees,
            'statusMessage' => $request->session()->get('status'),
            'employees' => $employees,
            'stats' => [
                'total' => $employees->count(),
                'active' => $employees->where('status', 'active')->count(),
                'onLeave' => $employees->where('status', 'floating')->count(),
                'inactive' => $employees
                    ->whereIn('status', ['suspended', 'resigned', 'terminated'])
                    ->count(),
            ],
        ]);
    }

    public function store(StoreEmployeeRequest $request, EmployeeWelcomeService $welcome): RedirectResponse
    {
        $data = $request->validated();

        $actorId = $request->user()->id;
        $user = DB::transaction(function () use ($data, $actorId): User {
            $employeeId = app(EmployeeNumberService::class)->next(trainee: $data['position'] === 'Trainee', allocate: true);

            $role = $this->roleValue($data['position']);

            $user = User::query()->create([
                'username' => $employeeId,
                'name' => $data['full_name'],
                'email' => $data['email'],
                'role' => $role,
                'password' => $employeeId,
            ]);

            if ($role === 'trainee') {
                $user->forceFill(['training_campaign_id' => $data['training_campaign_id'], 'training_status' => 'in_training'])->save();
            }

            $user->personalInformation()->create([
                'email' => $data['email'],
                'birth_date' => $data['birth_date'],
                'start_date' => $data['start_date'],
                'gender' => $data['gender'],
                'civil_status' => $data['civil_status'],
                'phone' => $data['phone'],
                'address' => $data['address'],
                'emergency_contact_name' => $data['emergency_contact_name'],
                'emergency_contact_relationship' => $data['emergency_contact_relationship'],
                'emergency_contact_phone' => $data['emergency_contact_phone'],
                'emergency_contact_address' => $data['emergency_contact_address'] ?? null,
            ]);

            $user->governmentDetails()->create([
                'sss_number' => $data['sss_number'] ?? null,
                'philhealth_number' => $data['philhealth_number'] ?? null,
                'pagibig_number' => $data['pagibig_number'] ?? null,
                'updated_by' => $actorId,
            ]);

            $user->faceCredential()->create([
                'encrypted_descriptor' => array_map(
                    static fn (mixed $value): float => (float) $value,
                    $data['face_descriptor'],
                ),
                'model_version' => $data['face_model_version'],
                'consented_at' => now(),
                'enrolled_at' => now(),
            ]);

            return $user;
        }, attempts: 3);

        $sent = $welcome->send($user, $user->username);

        return to_route($data['position'] === 'Trainee' ? 'trainees' : 'employees')->with('status',
            'Account created successfully. '.($sent
                ? 'The welcome email with login credentials was accepted by the mail server for '.$user->email.'. '
                : 'The welcome email could not be sent. Check the email settings; the employee can use Forgot your password to set a password once delivery is available. ')
            .'Assign a campaign schedule to enable attendance.');
    }

    public function update(UpdateEmployeeRequest $request, User $employee, EmployeeRoleService $roles): RedirectResponse
    {
        $data = $request->validated();

        DB::transaction(function () use ($data, $employee, $request, $roles): void {
            $roles->change($request->user(), $employee, $this->roleValue($data['position']));
            if ($data['status'] !== $employee->status) {
                if ($employee->role === 'trainee') {
                    throw ValidationException::withMessages(['status' => 'Use Employee Status to choose Active Trainee, Passed, or Failed.']);
                }
                app(AccountStatusService::class)->update($request->user(), $employee, $data['status']);
            }
            $employee->update([
                'name' => $data['full_name'],
                'email' => $data['email'],
                ...(! empty($data['new_password']) ? ['password' => $data['new_password']] : []),
            ]);

            $employee->personalInformation()->updateOrCreate(
                ['user_id' => $employee->id],
                [
                    'email' => $data['email'],
                    'birth_date' => $data['birth_date'],
                    'start_date' => $data['start_date'],
                    'gender' => $data['gender'],
                    'civil_status' => $data['civil_status'],
                    'phone' => $data['phone'],
                    'address' => $data['address'],
                    'emergency_contact_name' => $data['emergency_contact_name'],
                    'emergency_contact_relationship' => $data['emergency_contact_relationship'],
                    'emergency_contact_phone' => $data['emergency_contact_phone'],
                    'emergency_contact_address' => $data['emergency_contact_address'] ?? null,
                ],
            );

            $employee->governmentDetails()->updateOrCreate(
                ['user_id' => $employee->id],
                [
                    'sss_number' => $data['sss_number'] ?? null,
                    'philhealth_number' => $data['philhealth_number'] ?? null,
                    'pagibig_number' => $data['pagibig_number'] ?? null,
                    'updated_by' => $request->user()->id,
                ],
            );
        });

        return to_route('employees')->with('status', 'Employee information updated successfully.');
    }

    public function updateRole(Request $request, User $employee, EmployeeRoleService $roles): RedirectResponse
    {
        abort_unless(app(RolePermissionService::class)->can($request->user(), 'employees.manage'), 403);
        $data = $request->validate(['position' => ['required', Rule::in(array_keys(EmployeeRoleService::ROLES))]]);
        $roles->change($request->user(), $employee, $this->roleValue($data['position']));

        return to_route('employees')->with('status', $employee->name.' is now '.$data['position'].'.');
    }

    private function positionLabel(string $role): string
    {
        return match ($role) {
            'admin' => 'Admin',
            'team_leader' => 'Team Leader',
            'agent' => 'Agent',
            'it_admin' => 'IT Admin',
            'it_support' => 'IT Support',
            'qa_admin' => 'QA Assessment Admin',
            'it_developer' => 'IT Developer',
            default => ucwords(str_replace('_', ' ', $role)),
        };
    }

    private function roleValue(string $position): string
    {
        return EmployeeRoleService::ROLES[$position];
    }
}
