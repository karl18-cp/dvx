<?php

namespace App\Http\Controllers;

use App\Models\SensitiveDataAccessLog;
use App\Models\User;
use App\Services\RolePermissionService;
use App\Services\SensitiveDataAccessService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SensitiveDataAccessReportController extends Controller
{
    private const TYPES = ['bank_information', 'contract', 'salary', 'resume', 'biometric', 'access_report'];

    private const ACTIONS = ['list', 'view', 'preview', 'download', 'system_verification', 'report_view'];

    public function __invoke(Request $request, RolePermissionService $permissions, SensitiveDataAccessService $access): Response
    {
        $actor = $request->user()->fresh();
        abort_unless($permissions->can($actor, 'sensitive_access.view'), 403);
        $filters = $request->validate([
            'data_type' => ['nullable', Rule::in(self::TYPES)],
            'action' => ['nullable', Rule::in(self::ACTIONS)],
            'actor_id' => ['nullable', 'integer', 'exists:users,id'],
            'subject_user_id' => ['nullable', 'integer', 'exists:users,id'],
            'date_from' => ['nullable', 'date'],
            'date_to' => ['nullable', 'date', 'after_or_equal:date_from'],
            'search' => ['nullable', 'string', 'max:120'],
        ]);
        $access->record($actor, 'access_report', 'report_view', SensitiveDataAccessLog::class, context: 'Sensitive Data Access Report', metadata: ['scope' => array_filter($filters)]);

        $query = SensitiveDataAccessLog::query()->with(['actor:id,name,username,role,profile_photo_path', 'subject:id,name,username,role,profile_photo_path'])
            ->when($filters['data_type'] ?? null, fn (Builder $query, $value) => $query->where('data_type', $value))
            ->when($filters['action'] ?? null, fn (Builder $query, $value) => $query->where('action', $value))
            ->when($filters['actor_id'] ?? null, fn (Builder $query, $value) => $query->where('actor_id', $value))
            ->when($filters['subject_user_id'] ?? null, fn (Builder $query, $value) => $query->where('subject_user_id', $value))
            ->when($filters['date_from'] ?? null, fn (Builder $query, $value) => $query->where('accessed_at', '>=', CarbonImmutable::parse($value)->startOfDay()))
            ->when($filters['date_to'] ?? null, fn (Builder $query, $value) => $query->where('accessed_at', '<=', CarbonImmutable::parse($value)->endOfDay()))
            ->when($filters['search'] ?? null, function (Builder $query, $search) {
                $query->where(fn (Builder $match) => $match->where('context', 'like', '%'.$search.'%')
                    ->orWhere('ip_address', 'like', '%'.$search.'%')
                    ->orWhereHas('actor', fn (Builder $user) => $user->where('name', 'like', '%'.$search.'%')->orWhere('username', 'like', '%'.$search.'%'))
                    ->orWhereHas('subject', fn (Builder $user) => $user->where('name', 'like', '%'.$search.'%')->orWhere('username', 'like', '%'.$search.'%')));
            });

        return Inertia::render('sensitive-data-access-report', [
            'logs' => $query->latest('accessed_at')->paginate(30)->withQueryString(),
            'filters' => ['data_type' => $filters['data_type'] ?? '', 'action' => $filters['action'] ?? '', 'actor_id' => $filters['actor_id'] ?? '', 'subject_user_id' => $filters['subject_user_id'] ?? '', 'date_from' => $filters['date_from'] ?? '', 'date_to' => $filters['date_to'] ?? '', 'search' => $filters['search'] ?? ''],
            'users' => User::query()->whereNotNull('username')->orderBy('name')->get(['id', 'name', 'username', 'role']),
            'summary' => [
                'today' => SensitiveDataAccessLog::query()->where('accessed_at', '>=', now()->startOfDay())->count(),
                'last_seven_days' => SensitiveDataAccessLog::query()->where('accessed_at', '>=', now()->subDays(7))->count(),
                'unique_viewers' => SensitiveDataAccessLog::query()->where('accessed_at', '>=', now()->subDays(30))->distinct('actor_id')->count('actor_id'),
                'biometric_uses' => SensitiveDataAccessLog::query()->where('data_type', 'biometric')->where('accessed_at', '>=', now()->startOfMonth())->count(),
            ],
        ]);
    }
}
