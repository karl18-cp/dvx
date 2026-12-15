<?php

namespace App\Http\Controllers;

use App\Models\CompanyAsset;
use App\Models\CompanyAssetAssignment;
use App\Models\User;
use App\Services\AssessmentNotificationService;
use App\Services\AuditLogService;
use App\Services\RolePermissionService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class CompanyAssetController extends Controller
{
    private const CATEGORIES = ['monitor', 'system_unit', 'headset', 'camera', 'id_card', 'access_card', 'phone', 'peripheral', 'other'];

    private const CONDITIONS = ['new', 'good', 'fair', 'damaged', 'unusable'];

    private const STATUSES = ['available', 'assigned', 'maintenance', 'retired', 'lost'];

    public function index(Request $request, RolePermissionService $permissions): Response
    {
        $actor = $this->actor($request);
        abort_unless($permissions->can($actor, 'assets.view'), 403);
        $canManage = $permissions->can($actor, 'assets.manage');
        $filters = $request->validate([
            'scope' => ['nullable', Rule::in(['mine', 'inventory'])],
            'search' => ['nullable', 'string', 'max:120'],
            'category' => ['nullable', Rule::in(self::CATEGORIES)],
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'condition' => ['nullable', Rule::in(self::CONDITIONS)],
        ]);
        $scope = $canManage && ($filters['scope'] ?? 'mine') === 'inventory' ? 'inventory' : 'mine';
        $query = CompanyAsset::query()->with([
            'activeAssignment.employee:id,name,username,role,profile_photo_path',
            'assignments' => fn ($query) => $query->with(['employee:id,name,username,profile_photo_path', 'assigner:id,name', 'receiver:id,name'])->latest('assigned_at'),
        ])->when($scope === 'mine', fn (Builder $query) => $query->whereHas('activeAssignment', fn (Builder $assignment) => $assignment->where('employee_id', $actor->id)))
            ->when($filters['category'] ?? null, fn (Builder $query, $value) => $query->where('category', $value))
            ->when($filters['status'] ?? null, fn (Builder $query, $value) => $query->where('status', $value))
            ->when($filters['condition'] ?? null, fn (Builder $query, $value) => $query->where('condition', $value))
            ->when($filters['search'] ?? null, function (Builder $query, $search) {
                $query->where(fn (Builder $match) => $match->where('asset_tag', 'like', '%'.$search.'%')->orWhere('serial_number', 'like', '%'.$search.'%')->orWhere('name', 'like', '%'.$search.'%')->orWhere('brand', 'like', '%'.$search.'%')->orWhere('model', 'like', '%'.$search.'%')->orWhereHas('activeAssignment.employee', fn (Builder $employee) => $employee->where('name', 'like', '%'.$search.'%')->orWhere('username', 'like', '%'.$search.'%')));
            });

        $summaryBase = CompanyAsset::query()->when($scope === 'mine', fn ($query) => $query->whereHas('activeAssignment', fn ($assignment) => $assignment->where('employee_id', $actor->id)));

        return Inertia::render('company-assets', [
            'assets' => $query->orderBy('asset_tag')->paginate(25)->withQueryString()->through(fn (CompanyAsset $asset) => $this->row($asset, $canManage, $actor->id)),
            'canManage' => $canManage,
            'scope' => $scope,
            'filters' => ['search' => $filters['search'] ?? '', 'category' => $filters['category'] ?? '', 'status' => $filters['status'] ?? '', 'condition' => $filters['condition'] ?? ''],
            'employees' => $canManage ? User::query()->where('status', 'active')->whereNotNull('username')->orderBy('name')->get(['id', 'name', 'username', 'role', 'profile_photo_path']) : [],
            'formSuggestions' => $canManage ? $this->formSuggestions($actor) : [],
            'summary' => [
                'total' => (clone $summaryBase)->count(),
                'assigned' => (clone $summaryBase)->where('status', 'assigned')->count(),
                'available' => (clone $summaryBase)->where('status', 'available')->count(),
                'attention' => (clone $summaryBase)->where(fn ($query) => $query->whereIn('status', ['maintenance', 'lost'])->orWhereIn('condition', ['damaged', 'unusable']))->count(),
            ],
        ]);
    }

    public function store(Request $request, RolePermissionService $permissions, AuditLogService $audit): RedirectResponse
    {
        $actor = $this->manager($request, $permissions);
        $data = $this->validateAsset($request);
        $request->validate(['request_key' => ['required', 'uuid', 'unique:company_assets,request_key']]);
        $asset = CompanyAsset::create([...$data, 'request_key' => $request->input('request_key'), 'created_by' => $actor->id, 'status' => 'available']);
        $audit->record($actor, 'assets', 'Company asset registered', $asset, metadata: $asset->only(['asset_tag', 'category', 'name', 'serial_number', 'condition', 'status']));

        return back()->with('success', 'Asset '.$asset->asset_tag.' was registered.');
    }

    public function update(Request $request, CompanyAsset $asset, RolePermissionService $permissions, AuditLogService $audit): RedirectResponse
    {
        $actor = $this->manager($request, $permissions);
        $data = $this->validateAsset($request, $asset);
        $version = $request->validate(['version' => ['required', 'integer', 'min:1']])['version'];
        DB::transaction(function () use ($actor, $asset, $audit, $data, $version) {
            $locked = CompanyAsset::query()->lockForUpdate()->findOrFail($asset->id);
            if ($locked->version !== $version) {
                throw ValidationException::withMessages(['version' => 'This asset changed elsewhere. Refresh before saving again.']);
            }
            $hasAssignment = CompanyAssetAssignment::query()->where('asset_id', $locked->id)->whereNull('returned_at')->exists();
            if (($hasAssignment && $data['status'] !== 'assigned') || (! $hasAssignment && $data['status'] === 'assigned')) {
                throw ValidationException::withMessages(['status' => 'Assigned status is controlled by the assignment and return workflow.']);
            }
            $before = $locked->toArray();
            $locked->update([...$data, 'version' => $locked->version + 1]);
            $audit->record($actor, 'assets', 'Company asset updated', $locked, metadata: ['before' => $before, 'after' => $locked->fresh()->toArray()]);
        });

        return back()->with('success', 'Asset updated.');
    }

    public function destroy(Request $request, CompanyAsset $asset, RolePermissionService $permissions, AuditLogService $audit): RedirectResponse
    {
        $actor = $this->manager($request, $permissions);
        $version = $request->validate(['version' => ['required', 'integer', 'min:1']])['version'];

        DB::transaction(function () use ($actor, $asset, $audit, $version) {
            $locked = CompanyAsset::query()->lockForUpdate()->findOrFail($asset->id);
            if ($locked->version !== $version) {
                throw ValidationException::withMessages(['version' => 'This asset changed elsewhere. Reopen it before deleting.']);
            }
            if ($locked->assignments()->exists()) {
                throw ValidationException::withMessages(['asset' => 'This asset has assignment history. Retire it to preserve its records.']);
            }

            $audit->record($actor, 'assets', 'Company asset deleted', $locked, metadata: $locked->only(['asset_tag', 'category', 'name', 'serial_number', 'condition', 'status']));
            $locked->delete();
        });

        return back()->with('success', 'Asset '.$asset->asset_tag.' was deleted.');
    }

    public function assign(Request $request, CompanyAsset $asset, RolePermissionService $permissions, AuditLogService $audit, AssessmentNotificationService $notifications): RedirectResponse
    {
        $actor = $this->manager($request, $permissions);
        $data = $request->validate([
            'employee_id' => ['required', 'integer', Rule::exists('users', 'id')->where('status', 'active')],
            'expected_return_at' => ['nullable', 'date', 'after_or_equal:today'],
            'assignment_notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $employee = User::findOrFail($data['employee_id']);
        abort_unless($employee->canAccessAccount(), 422, 'This employee cannot currently access the system.');

        $assignment = DB::transaction(function () use ($actor, $asset, $data, $audit) {
            $locked = CompanyAsset::query()->lockForUpdate()->findOrFail($asset->id);
            if ($locked->status !== 'available' || CompanyAssetAssignment::where('asset_id', $locked->id)->whereNull('returned_at')->exists()) {
                throw ValidationException::withMessages(['asset' => 'Only available, unassigned assets can be assigned.']);
            }
            $assignment = CompanyAssetAssignment::create([...$data, 'asset_id' => $locked->id, 'assigned_by' => $actor->id, 'assigned_at' => now(), 'condition_at_assignment' => $locked->condition]);
            $locked->update(['status' => 'assigned', 'version' => $locked->version + 1]);
            $audit->record($actor, 'assets', 'Company asset assigned', $assignment, metadata: ['asset_id' => $locked->id, 'asset_tag' => $locked->asset_tag, 'employee_id' => $assignment->employee_id, 'condition' => $assignment->condition_at_assignment], subjectId: $assignment->employee_id);

            return $assignment;
        });
        $notifications->createForUser($employee, "asset:{$asset->id}:assigned:{$assignment->id}", 'asset', 'Company asset assigned to you', $asset->asset_tag.' · '.$asset->name, '/assets?scope=mine');

        return back()->with('success', 'Asset assigned to '.$employee->name.'.');
    }

    public function returnAsset(Request $request, CompanyAsset $asset, RolePermissionService $permissions, AuditLogService $audit, AssessmentNotificationService $notifications): RedirectResponse
    {
        $actor = $this->manager($request, $permissions);
        $data = $request->validate([
            'condition_at_return' => ['required', Rule::in(self::CONDITIONS)],
            'next_status' => ['required', Rule::in(['available', 'maintenance', 'retired', 'lost'])],
            'return_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $assignment = DB::transaction(function () use ($actor, $asset, $data, $audit) {
            $locked = CompanyAsset::query()->lockForUpdate()->findOrFail($asset->id);
            $assignment = CompanyAssetAssignment::query()->where('asset_id', $locked->id)->whereNull('returned_at')->lockForUpdate()->first();
            if (! $assignment) {
                throw ValidationException::withMessages(['asset' => 'This asset has no active assignment.']);
            }
            $assignment->update([...$data, 'returned_to' => $actor->id, 'returned_at' => now()]);
            $locked->update(['condition' => $data['condition_at_return'], 'status' => $data['next_status'], 'version' => $locked->version + 1]);
            $audit->record($actor, 'assets', 'Company asset returned', $assignment, metadata: ['asset_id' => $locked->id, 'asset_tag' => $locked->asset_tag, 'employee_id' => $assignment->employee_id, 'condition' => $data['condition_at_return'], 'next_status' => $data['next_status']], subjectId: $assignment->employee_id);

            return $assignment;
        });
        $employee = User::find($assignment->employee_id);
        if ($employee) {
            $notifications->createForUser($employee, "asset:{$asset->id}:returned:{$assignment->id}", 'asset', 'Company asset return recorded', $asset->asset_tag.' · '.$asset->name, '/assets?scope=mine');
        }

        return back()->with('success', 'Asset return recorded.');
    }

    private function validateAsset(Request $request, ?CompanyAsset $asset = null): array
    {
        return $request->validate([
            'asset_tag' => ['required', 'string', 'max:60', Rule::unique('company_assets', 'asset_tag')->ignore($asset?->id)],
            'category' => ['required', Rule::in(self::CATEGORIES)],
            'name' => ['required', 'string', 'max:180'],
            'brand' => ['nullable', 'string', 'max:120'],
            'model' => ['nullable', 'string', 'max:120'],
            'serial_number' => ['nullable', 'string', 'max:160', Rule::unique('company_assets', 'serial_number')->ignore($asset?->id)],
            'condition' => ['required', Rule::in(self::CONDITIONS)],
            'status' => ['required', Rule::in(self::STATUSES)],
            'purchase_date' => ['nullable', 'date', 'before_or_equal:today'],
            'purchase_cost' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'warranty_expires_at' => ['nullable', 'date'],
            'location' => ['nullable', 'string', 'max:180'],
            'notes' => ['nullable', 'string', 'max:3000'],
        ]);
    }

    private function row(CompanyAsset $asset, bool $canManage, int $viewerId): array
    {
        return [
            ...$asset->only(['id', 'asset_tag', 'category', 'name', 'brand', 'model', 'serial_number', 'condition', 'status', 'purchase_cost', 'location', 'notes', 'version']),
            'purchase_cost' => $canManage ? $asset->purchase_cost : null,
            'notes' => $canManage ? $asset->notes : null,
            'purchase_date' => $asset->purchase_date?->toDateString(),
            'warranty_expires_at' => $asset->warranty_expires_at?->toDateString(),
            'warranty_expired' => $asset->warranty_expires_at?->isPast() ?? false,
            'active_assignment' => $asset->activeAssignment ? $this->assignmentRow($asset->activeAssignment) : null,
            'assignments' => $asset->assignments
                ->when(! $canManage, fn ($assignments) => $assignments->where('employee_id', $viewerId))
                ->map(fn (CompanyAssetAssignment $assignment) => $this->assignmentRow($assignment))->values(),
        ];
    }

    private function assignmentRow(CompanyAssetAssignment $assignment): array
    {
        return [
            ...$assignment->only(['id', 'employee_id', 'condition_at_assignment', 'condition_at_return', 'assignment_notes', 'return_notes']),
            'employee' => $assignment->employee,
            'assigned_by' => $assignment->assigner?->name,
            'returned_to' => $assignment->receiver?->name,
            'assigned_at' => $assignment->assigned_at?->toIso8601String(),
            'expected_return_at' => $assignment->expected_return_at?->toDateString(),
            'returned_at' => $assignment->returned_at?->toIso8601String(),
        ];
    }

    private function formSuggestions(User $actor): array
    {
        $recentByActor = CompanyAsset::query()
            ->where('created_by', $actor->id)
            ->latest('id')
            ->limit(200)
            ->get(['asset_tag', 'category', 'brand', 'name', 'location']);
        $recentCompanyWide = CompanyAsset::query()
            ->latest('id')
            ->limit(500)
            ->get(['asset_tag', 'category', 'brand', 'name', 'location']);

        $sequences = [];
        CompanyAsset::query()->pluck('asset_tag')->each(function (string $tag) use (&$sequences): void {
            if (! preg_match('/^(.*?)(\d+)$/u', trim($tag), $matches)) {
                return;
            }

            $key = mb_strtolower($matches[1]);
            $number = (int) $matches[2];
            $sequences[$key] = [
                'max' => max($number, $sequences[$key]['max'] ?? 0),
                'width' => max(strlen($matches[2]), $sequences[$key]['width'] ?? 0),
            ];
        });

        $suggestions = [];
        foreach (self::CATEGORIES as $category) {
            $recent = $recentByActor->where('category', $category)->take(20)->values();
            if ($recent->isEmpty()) {
                $recent = $recentCompanyWide->where('category', $category)->take(20)->values();
            }

            $values = fn (string $field) => $recent->pluck($field)
                ->filter(fn ($value) => is_string($value) && trim($value) !== '')
                ->map(fn (string $value) => trim($value))
                ->unique(fn (string $value) => mb_strtolower($value))
                ->take(10)
                ->values();

            $assetTags = $recent->pluck('asset_tag')->map(function (string $tag) use ($sequences): ?array {
                if (! preg_match('/^(.*?)(\d+)$/u', trim($tag), $matches)) {
                    return null;
                }

                $sequence = $sequences[mb_strtolower($matches[1])] ?? null;
                if (! $sequence) {
                    return null;
                }

                return [
                    'previous' => $tag,
                    'next' => $matches[1].str_pad((string) ($sequence['max'] + 1), $sequence['width'], '0', STR_PAD_LEFT),
                ];
            })->filter()->unique('next')->take(8)->values();

            $suggestions[$category] = [
                'asset_tags' => $assetTags,
                'brands' => $values('brand'),
                'names' => $values('name'),
                'locations' => $values('location'),
            ];
        }

        return $suggestions;
    }

    private function manager(Request $request, RolePermissionService $permissions): User
    {
        $actor = $this->actor($request);
        abort_unless($permissions->can($actor, 'assets.manage'), 403);

        return $actor;
    }

    private function actor(Request $request): User
    {
        $actor = $request->user()->fresh();
        abort_unless($actor->canAccessAccount(), 403);

        return $actor;
    }
}
