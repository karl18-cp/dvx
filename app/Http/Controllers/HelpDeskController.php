<?php

namespace App\Http\Controllers;

use App\Models\HelpDeskReply;
use App\Models\HelpDeskTicket;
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

class HelpDeskController extends Controller
{
    private const CATEGORIES = ['it', 'hr', 'payroll', 'facility', 'account_access'];

    private const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

    private const STATUSES = ['open', 'in_progress', 'waiting_for_employee', 'resolved', 'closed'];

    private const SLA_HOURS = ['low' => 72, 'normal' => 24, 'high' => 8, 'urgent' => 4];

    public function index(Request $request, RolePermissionService $permissions): Response
    {
        $actor = $this->actor($request);
        abort_unless($permissions->can($actor, 'help_desk.view'), 403);
        $manageable = $this->manageableCategories($actor, $permissions);
        $filters = $request->validate([
            'scope' => ['nullable', Rule::in(['mine', 'queue'])],
            'category' => ['nullable', Rule::in(self::CATEGORIES)],
            'priority' => ['nullable', Rule::in(self::PRIORITIES)],
            'status' => ['nullable', Rule::in(self::STATUSES)],
            'search' => ['nullable', 'string', 'max:120'],
        ]);
        $scope = ($filters['scope'] ?? 'mine') === 'queue' && $manageable ? 'queue' : 'mine';
        $query = HelpDeskTicket::query()
            ->with(['requester:id,name,username,role,profile_photo_path', 'assignee:id,name,username,profile_photo_path', 'replies.author:id,name,username,role,profile_photo_path'])
            ->when($scope === 'mine', fn (Builder $query) => $query->where('requester_id', $actor->id))
            ->when($scope === 'queue', fn (Builder $query) => $query->whereIn('category', $manageable))
            ->when($filters['category'] ?? null, fn (Builder $query, $category) => $query->where('category', $category))
            ->when($filters['priority'] ?? null, fn (Builder $query, $priority) => $query->where('priority', $priority))
            ->when($filters['status'] ?? null, fn (Builder $query, $status) => $query->where('status', $status))
            ->when($filters['search'] ?? null, function (Builder $query, $search) {
                $query->where(fn (Builder $match) => $match->where('ticket_number', 'like', '%'.$search.'%')
                    ->orWhere('subject', 'like', '%'.$search.'%')
                    ->orWhereHas('requester', fn (Builder $employee) => $employee->where('name', 'like', '%'.$search.'%')->orWhere('username', 'like', '%'.$search.'%')));
            });

        $summaryBase = HelpDeskTicket::query()->when($scope === 'mine', fn ($query) => $query->where('requester_id', $actor->id), fn ($query) => $query->whereIn('category', $manageable));

        return Inertia::render('help-desk', [
            'tickets' => $query->orderByRaw("CASE priority WHEN 'urgent' THEN 1 WHEN 'high' THEN 2 WHEN 'normal' THEN 3 ELSE 4 END")
                ->orderBy('service_due_at')->paginate(25)->withQueryString()->through(fn (HelpDeskTicket $ticket) => $this->ticketRow($ticket, $scope === 'queue')),
            'scope' => $scope,
            'canManage' => (bool) $manageable,
            'manageableCategories' => $manageable,
            'filters' => ['category' => $filters['category'] ?? '', 'priority' => $filters['priority'] ?? '', 'status' => $filters['status'] ?? '', 'search' => $filters['search'] ?? ''],
            'handlers' => $this->handlers($manageable),
            'summary' => [
                'open' => (clone $summaryBase)->where('status', 'open')->count(),
                'in_progress' => (clone $summaryBase)->where('status', 'in_progress')->count(),
                'waiting' => (clone $summaryBase)->where('status', 'waiting_for_employee')->count(),
                'overdue' => (clone $summaryBase)->whereNotIn('status', ['resolved', 'closed'])->where('service_due_at', '<', now())->count(),
            ],
        ]);
    }

    public function store(Request $request, RolePermissionService $permissions, AuditLogService $audit, AssessmentNotificationService $notifications): RedirectResponse
    {
        $actor = $this->actor($request);
        abort_unless($permissions->can($actor, 'help_desk.view'), 403);
        $data = $request->validate([
            'request_key' => ['required', 'uuid'],
            'category' => ['required', Rule::in(self::CATEGORIES)],
            'priority' => ['required', Rule::in(self::PRIORITIES)],
            'subject' => ['required', 'string', 'min:5', 'max:180'],
            'description' => ['required', 'string', 'min:10', 'max:5000'],
        ]);

        $ticket = DB::transaction(function () use ($actor, $data) {
            $ticket = HelpDeskTicket::query()->firstOrCreate(
                ['request_key' => $data['request_key']],
                [...$data, 'requester_id' => $actor->id, 'status' => 'open', 'service_due_at' => now()->addHours(self::SLA_HOURS[$data['priority']])],
            );
            if (! $ticket->ticket_number) {
                $ticket->update(['ticket_number' => 'HD-'.now()->format('Y').'-'.str_pad((string) $ticket->id, 6, '0', STR_PAD_LEFT)]);
            }

            return $ticket;
        });

        if ($ticket->wasRecentlyCreated) {
            $audit->record($actor, 'help_desk', 'Help desk ticket submitted', $ticket, metadata: $ticket->only(['ticket_number', 'category', 'priority', 'subject', 'service_due_at']), subjectId: $actor->id);
            $this->notifyQueue($ticket, $notifications);
        }

        return back()->with('success', 'Ticket '.$ticket->ticket_number.' was submitted.');
    }

    public function update(Request $request, HelpDeskTicket $ticket, RolePermissionService $permissions, AuditLogService $audit, AssessmentNotificationService $notifications): RedirectResponse
    {
        $actor = $this->actor($request);
        $this->authorizeManager($actor, $ticket, $permissions);
        $data = $request->validate([
            'status' => ['required', Rule::in(self::STATUSES)],
            'priority' => ['required', Rule::in(self::PRIORITIES)],
            'assigned_to' => ['nullable', 'integer', Rule::exists('users', 'id')->where('status', 'active')],
            'resolution_summary' => ['nullable', 'required_if:status,resolved,closed', 'string', 'max:3000'],
        ]);
        if ($data['assigned_to'] && ! $this->userCanManageCategory(User::findOrFail($data['assigned_to']), $ticket->category, $permissions)) {
            throw ValidationException::withMessages(['assigned_to' => 'That employee cannot manage this department queue.']);
        }

        $before = $ticket->only(['status', 'priority', 'assigned_to', 'resolution_summary', 'service_due_at']);
        $priorityChanged = $ticket->priority !== $data['priority'];
        $ticket->update([
            ...$data,
            'service_due_at' => $priorityChanged && ! in_array($data['status'], ['resolved', 'closed'], true) ? now()->addHours(self::SLA_HOURS[$data['priority']]) : $ticket->service_due_at,
            'first_response_at' => $ticket->first_response_at ?? now(),
            'resolved_at' => $data['status'] === 'resolved' ? ($ticket->resolved_at ?? now()) : ($data['status'] === 'closed' ? $ticket->resolved_at : null),
            'closed_at' => $data['status'] === 'closed' ? now() : null,
        ]);
        $audit->record($actor, 'help_desk', 'Help desk ticket updated', $ticket, metadata: ['before' => $before, 'after' => $ticket->only(['status', 'priority', 'assigned_to', 'resolution_summary', 'service_due_at'])], subjectId: $ticket->requester_id);
        $ticket->load(['requester', 'assignee']);
        $notifications->createForUser($ticket->requester, "help-desk:{$ticket->id}:status:{$ticket->updated_at->getTimestamp()}", 'help_desk', 'Ticket '.$ticket->ticket_number.' updated', 'Status: '.str($ticket->status)->replace('_', ' ').'.'.($ticket->resolution_summary ? "\n".$ticket->resolution_summary : ''), '/help-desk?scope=mine');
        if ($ticket->assigned_to && (int) $before['assigned_to'] !== $ticket->assigned_to) {
            $notifications->createForUser($ticket->assignee, "help-desk:{$ticket->id}:assigned:{$ticket->assigned_to}", 'help_desk', 'Help desk ticket assigned to you', $ticket->ticket_number.' · '.$ticket->priority.' · '.$ticket->subject, '/help-desk?scope=queue');
        }

        return back()->with('success', 'Ticket updated.');
    }

    public function reply(Request $request, HelpDeskTicket $ticket, RolePermissionService $permissions, AuditLogService $audit, AssessmentNotificationService $notifications): RedirectResponse
    {
        $actor = $this->actor($request);
        $manager = $this->userCanManageCategory($actor, $ticket->category, $permissions);
        abort_unless($ticket->requester_id === $actor->id || $manager, 403);
        abort_if($ticket->status === 'closed', 422, 'Closed tickets cannot receive replies.');
        $data = $request->validate(['message' => ['required', 'string', 'min:2', 'max:4000'], 'is_internal' => ['sometimes', 'boolean']]);
        abort_if(($data['is_internal'] ?? false) && ! $manager, 403);

        $reply = HelpDeskReply::create(['ticket_id' => $ticket->id, 'author_id' => $actor->id, 'message' => $data['message'], 'is_internal' => (bool) ($data['is_internal'] ?? false)]);
        if ($manager && ! $ticket->first_response_at) {
            $ticket->update(['first_response_at' => now(), 'status' => $ticket->status === 'open' ? 'in_progress' : $ticket->status]);
        } elseif (! $manager && $ticket->status === 'waiting_for_employee') {
            $ticket->update(['status' => 'in_progress']);
        }
        $audit->record($actor, 'help_desk', ($reply->is_internal ? 'Internal help desk note added' : 'Help desk reply added'), $reply, metadata: ['ticket_id' => $ticket->id, 'ticket_number' => $ticket->ticket_number], subjectId: $ticket->requester_id);

        if (! $reply->is_internal) {
            if ($manager) {
                $ticket->load('requester');
                $notifications->createForUser($ticket->requester, "help-desk:{$ticket->id}:reply:{$reply->id}", 'help_desk', 'New reply on '.$ticket->ticket_number, mb_substr($reply->message, 0, 500), '/help-desk?scope=mine');
            } else {
                $this->notifyQueue($ticket, $notifications, 'Employee replied to '.$ticket->ticket_number, 'reply:'.$reply->id);
            }
        }

        return back()->with('success', $reply->is_internal ? 'Internal note added.' : 'Reply sent.');
    }

    private function ticketRow(HelpDeskTicket $ticket, bool $managerView): array
    {
        $replies = $managerView ? $ticket->replies : $ticket->replies->where('is_internal', false)->values();

        return [
            ...$ticket->only(['id', 'ticket_number', 'requester_id', 'assigned_to', 'category', 'priority', 'status', 'subject', 'description', 'resolution_summary']),
            'requester' => $ticket->requester,
            'assignee' => $ticket->assignee,
            'service_due_at' => $ticket->service_due_at?->toIso8601String(),
            'first_response_at' => $ticket->first_response_at?->toIso8601String(),
            'resolved_at' => $ticket->resolved_at?->toIso8601String(),
            'created_at' => $ticket->created_at?->toIso8601String(),
            'is_overdue' => ! in_array($ticket->status, ['resolved', 'closed'], true) && $ticket->service_due_at?->isPast(),
            'replies' => $replies->map(fn (HelpDeskReply $reply) => [...$reply->only(['id', 'message', 'is_internal']), 'created_at' => $reply->created_at?->toIso8601String(), 'author' => $reply->author])->values(),
        ];
    }

    private function manageableCategories(User $user, RolePermissionService $permissions): array
    {
        if (! $permissions->can($user, 'help_desk.manage')) {
            return [];
        }
        if (in_array($user->role, ['admin'], true)) {
            return self::CATEGORIES;
        }
        if ($user->role === 'accounting') {
            return ['payroll'];
        }
        if (in_array($user->role, ['it_admin', 'it_support', 'it_developer'], true)) {
            return ['it', 'account_access'];
        }
        if ($user->role === 'manager') {
            return ['hr', 'facility'];
        }

        return [];
    }

    private function userCanManageCategory(User $user, string $category, RolePermissionService $permissions): bool
    {
        return in_array($category, $this->manageableCategories($user, $permissions), true);
    }

    private function authorizeManager(User $actor, HelpDeskTicket $ticket, RolePermissionService $permissions): void
    {
        abort_unless($this->userCanManageCategory($actor, $ticket->category, $permissions), 403);
    }

    private function handlers(array $categories)
    {
        if (! $categories) {
            return [];
        }

        $permissions = app(RolePermissionService::class);

        return User::query()->where('status', 'active')->whereIn('role', ['admin', 'manager', 'accounting', 'it_admin', 'it_support', 'it_developer'])
            ->orderBy('name')->get(['id', 'name', 'username', 'role', 'profile_photo_path'])
            ->filter(fn (User $user) => $permissions->can($user, 'help_desk.manage'))
            ->map(function (User $user) use ($permissions) {
                $user->setAttribute('manageable_categories', $this->manageableCategories($user, $permissions));

                return $user;
            })->filter(fn (User $user) => collect($user->manageable_categories)->intersect($categories)->isNotEmpty())->values();
    }

    private function notifyQueue(HelpDeskTicket $ticket, AssessmentNotificationService $notifications, ?string $title = null, string $event = 'queue'): void
    {
        $permissions = app(RolePermissionService::class);
        User::query()->where('status', 'active')->whereIn('role', ['admin', 'manager', 'accounting', 'it_admin', 'it_support', 'it_developer'])->get()
            ->filter(fn (User $user) => $this->userCanManageCategory($user, $ticket->category, $permissions))
            ->each(fn (User $user) => $notifications->createForUser($user, "help-desk:{$ticket->id}:{$event}:{$user->id}", 'help_desk', $title ?? 'New '.str($ticket->category)->replace('_', ' ').' ticket', $ticket->ticket_number.' · '.$ticket->priority.' · '.$ticket->subject, '/help-desk?scope=queue'));
    }

    private function actor(Request $request): User
    {
        $actor = $request->user()->fresh();
        abort_unless($actor->canAccessAccount(), 403);

        return $actor;
    }
}
