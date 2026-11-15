<?php

namespace App\Services;

use App\Jobs\SendWorkplaceEmail;
use App\Mail\WorkplaceUpdate;
use App\Models\AssessmentAssignment;
use App\Models\AssessmentNotification;
use App\Models\ChatMessage;
use App\Models\EmployeeFormResponse;
use App\Models\User;
use App\Models\WorkplaceEmailDelivery;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

class WorkplaceEmailService
{
    private const MANDATORY_TYPES = ['sanction', 'payroll', 'payslip', 'accounting_payment', 'payroll_adjustment', 'backpay'];

    public function start(): ?CarbonImmutable
    {
        return config('workplace-email.enabled') && config('workplace-email.start_at')
            ? CarbonImmutable::parse(config('workplace-email.start_at'), 'UTC') : null;
    }

    public function collect(): int
    {
        if (! $start = $this->start()) {
            return 0;
        }
        $created = 0;
        User::where('status', 'active')->chunkById(50, function ($users) use ($start, &$created) {
            foreach ($users as $user) {
                app(WorkplaceNotificationService::class)->sync($user);
                AssessmentNotification::where('recipient_id', $user->id)->where('created_at', '>=', $start)->chunkById(100, function ($items) use ($user, &$created) {
                    foreach ($items as $item) {
                        $created += $this->recordNotification($user, $item);
                    }
                });
            }
        });
        $this->dispatchPending();

        return $created;
    }

    public function collectChat(): int
    {
        if (! $start = $this->start()) {
            return 0;
        }
        $created = 0;
        User::where('status', 'active')->whereIn('role', ['admin', 'team_leader', 'agent'])->chunkById(50, function ($users) use (&$created) {
            foreach ($users as $user) {
                $mode = $this->preference($user)->email_delivery;
                if ($mode === 'in_system_only') {
                    continue;
                }
                $messages = $this->unreadMessages($user);
                if ($last = (clone $messages)->max('id')) {
                    $notBefore = $mode === 'immediate' ? $this->quietEnd($user) : $this->nextDigest($mode);
                    $key = $mode === 'immediate' ? 'chat:'.$last : 'chat:'.$mode.':'.$notBefore->toIso8601String();
                    $delivery = WorkplaceEmailDelivery::firstOrCreate(['event_key' => hash('sha256', $user->id.':'.$key)], [
                        'recipient_id' => $user->id, 'kind' => 'chat', 'payload' => ['last_id' => $last], 'not_before' => $notBefore,
                    ]);
                    if (! $delivery->wasRecentlyCreated && in_array($delivery->status, ['pending', 'failed'], true) && $last > ($delivery->payload['last_id'] ?? 0)) {
                        $delivery->update(['payload' => ['last_id' => $last]]);
                    }
                    $created += (int) $delivery->wasRecentlyCreated;
                }
            }
        });
        $this->dispatchPending();

        return $created;
    }

    public function collectWeekly(): int
    {
        if (! $this->start()) {
            return 0;
        }
        $end = CarbonImmutable::now(config('workplace-email.timezone'))->startOfWeek()->utc();
        $created = 0;
        User::where('status', 'active')->whereIn('role', ['admin', 'team_leader', 'agent'])->chunkById(50, function ($users) use ($end, &$created) {
            foreach ($users as $user) {
                if ($this->preference($user)->email_delivery !== 'in_system_only') {
                    $created += $this->record($user, 'ranking:'.$end->toDateString(), 'ranking', ['end' => $end->toIso8601String()], null, $this->quietEnd($user));
                }
            }
        });
        $this->dispatchPending();

        return $created;
    }

    private function record(User $user, string $key, string $kind, array $payload, ?int $notificationId = null, ?CarbonImmutable $notBefore = null): int
    {
        return (int) WorkplaceEmailDelivery::firstOrCreate(['event_key' => hash('sha256', $user->id.':'.$key)], [
            'recipient_id' => $user->id, 'notification_id' => $notificationId, 'kind' => $kind, 'payload' => $payload, 'not_before' => $notBefore,
        ])->wasRecentlyCreated;
    }

    private function recordNotification(User $user, AssessmentNotification $notification): int
    {
        if ($this->mandatory($notification)) {
            return $this->record($user, 'notification:'.$notification->deduplication_key, 'notification', [], $notification->id);
        }
        $mode = $this->preference($user)->email_delivery;
        if ($mode === 'in_system_only') {
            return 0;
        }
        if ($mode === 'immediate') {
            return $this->record($user, 'notification:'.$notification->deduplication_key, 'notification', [], $notification->id, $this->quietEnd($user));
        }

        return $this->recordDigest($user, $notification, $mode);
    }

    private function recordDigest(User $user, AssessmentNotification $notification, string $mode): int
    {
        $due = $this->nextDigest($mode);
        $key = hash('sha256', $user->id.':digest:'.$mode.':'.$due->toIso8601String());
        $delivery = WorkplaceEmailDelivery::firstOrCreate(['event_key' => $key], [
            'recipient_id' => $user->id, 'kind' => $mode, 'payload' => ['notification_ids' => []], 'not_before' => $due,
        ]);
        if ($delivery->wasRecentlyCreated || in_array($delivery->status, ['pending', 'failed'], true)) {
            $ids = collect($delivery->payload['notification_ids'] ?? [])->push($notification->id)->unique()->values()->all();
            $delivery->update(['payload' => ['notification_ids' => $ids], 'not_before' => $due]);
        }

        return (int) $delivery->wasRecentlyCreated;
    }

    public function dispatchPending(): void
    {
        WorkplaceEmailDelivery::whereIn('status', ['pending', 'failed'])->where('attempts', '<', 3)
            ->where(fn ($query) => $query->whereNull('not_before')->orWhere('not_before', '<=', now()))
            ->where(fn ($q) => $q->whereNull('queued_at')->orWhere('queued_at', '<', now()->subMinutes(30)))
            ->chunkById(100, function ($items) {
                foreach ($items as $item) {
                    DB::transaction(function () use ($item) {
                        $delivery = WorkplaceEmailDelivery::whereKey($item->id)->lockForUpdate()->first();
                        if (! $delivery || ! in_array($delivery->status, ['pending', 'failed']) || ($delivery->queued_at && $delivery->queued_at->gt(now()->subMinutes(30)))) {
                            return;
                        }
                        $delivery->update(['queued_at' => now()]);
                        SendWorkplaceEmail::dispatch($delivery->id)->afterCommit();
                    });
                }
            });
    }

    public function deliver(int $id): void
    {
        if (! $this->start()) {
            return;
        }
        $source = WorkplaceEmailDelivery::find($id);
        $user = $source ? User::find($source->recipient_id) : null;
        // Recheck role/team access and corrected or deleted workplace alerts at delivery time.
        if ($source?->kind === 'notification' && $user?->status === 'active') {
            app(WorkplaceNotificationService::class)->sync($user);
        }
        $failed = false;
        DB::transaction(function () use ($id, &$failed) {
            $delivery = WorkplaceEmailDelivery::whereKey($id)->lockForUpdate()->first();
            if (! $delivery || in_array($delivery->status, ['sent', 'skipped']) || $delivery->attempts >= 3) {
                return;
            }
            if ($delivery->not_before?->isFuture()) {
                return;
            }
            $user = User::find($delivery->recipient_id);
            if (! $user || $user->status !== 'active' || ! $this->validEmail($user->email)) {
                $delivery->update(['status' => 'skipped', 'failure_reason' => 'inactive_or_missing_deliverable_email']);

                return;
            }
            $content = $this->content($delivery, $user);
            if (! $content) {
                $delivery->update(['status' => 'skipped', 'failure_reason' => 'no_longer_relevant']);

                return;
            }
            $delivery->attempts++;
            try {
                Mail::to($user->email)->send(new WorkplaceUpdate($user->name, $content[0], $content[1]));
                $delivery->fill(['status' => 'sent', 'sent_at' => now(), 'failure_reason' => null]);
            } catch (\Throwable $exception) {
                $delivery->fill(['status' => 'failed', 'failure_reason' => class_basename($exception)]);
                $failed = true;
            }
            $delivery->save();
        });
        if ($failed) {
            throw new \RuntimeException('Workplace email delivery failed; see delivery status for retry tracking.');
        }
    }

    private function validEmail(?string $email): bool
    {
        return $email && filter_var($email, FILTER_VALIDATE_EMAIL)
            && ! preg_match('/@(?:[^@]+\.)?(?:local|test|invalid|localhost|example\.com|example\.org|example\.net)$/i', $email);
    }

    private function content(WorkplaceEmailDelivery $delivery, User $user): ?array
    {
        if ($delivery->kind === 'notification') {
            $item = AssessmentNotification::whereKey($delivery->notification_id)->where('recipient_id', $user->id)->first();
            if (! $item || $item->created_at->lt($this->start())) {
                return null;
            }
            if ($item->assignment_id && ! AssessmentAssignment::whereKey($item->assignment_id)->where('employee_id', $user->id)->exists()) {
                return null;
            }
            if (! $this->mandatory($item) && $this->preference($user)->email_delivery !== 'immediate') {
                return null;
            }

            return [$item->title, $item->message];
        }
        if (in_array($delivery->kind, ['daily_digest', 'weekly_digest'], true)) {
            if ($this->preference($user)->email_delivery !== $delivery->kind) {
                return null;
            }
            $items = AssessmentNotification::query()->where('recipient_id', $user->id)
                ->whereIn('id', $delivery->payload['notification_ids'] ?? [])->oldest()->get();
            if ($items->isEmpty()) {
                return null;
            }
            $label = $delivery->kind === 'daily_digest' ? 'daily' : 'weekly';
            $body = $items->map(fn (AssessmentNotification $item) => "• {$item->title}\n{$item->message}")->implode("\n\n");

            return ["Your Divertex {$label} digest", $body];
        }
        if (! in_array($user->role, ['admin', 'team_leader', 'agent'])) {
            return null;
        }
        if ($this->preference($user)->email_delivery === 'in_system_only') {
            return null;
        }
        if ($delivery->kind === 'ranking') {
            return $this->weeklyContent($user, CarbonImmutable::parse($delivery->payload['end']));
        }
        if ($delivery->kind === 'chat') {
            $messages = $this->unreadMessages($user)->where('id', '<=', $delivery->payload['last_id']);
            $count = (clone $messages)->count();

            return $count ? ['Unread DiverText messages', "You have {$count} unread message(s) in conversations available to your account. Open DiverText to read and reply.\n\nMessage contents are kept inside your portal."] : null;
        }

        return null;
    }

    private function preference(User $user)
    {
        return $user->relationLoaded('notificationPreference')
            ? ($user->notificationPreference ?? $user->notificationPreference()->make())
            : $user->notificationPreference()->firstOrNew();
    }

    private function mandatory(AssessmentNotification $notification): bool
    {
        return in_array($notification->type, self::MANDATORY_TYPES, true);
    }

    private function nextDigest(string $mode): CarbonImmutable
    {
        $now = CarbonImmutable::now(config('workplace-email.timezone'));
        if ($mode === 'daily_digest') {
            $due = $now->setTime(18, 0);

            return ($due->isFuture() ? $due : $due->addDay())->utc();
        }
        $due = $now->startOfWeek()->setTime(9, 0);

        return ($due->isFuture() ? $due : $due->addWeek())->utc();
    }

    private function quietEnd(User $user): ?CarbonImmutable
    {
        $preference = $this->preference($user);
        if (! $preference->quiet_hours_enabled) {
            return null;
        }
        $now = CarbonImmutable::now($preference->timezone);
        $start = $now->startOfDay()->setTimeFromTimeString($preference->quiet_start);
        $end = $now->startOfDay()->setTimeFromTimeString($preference->quiet_end);
        if ($start->lt($end)) {
            return $now->betweenIncluded($start, $end) ? $end->utc() : null;
        }
        if ($now->gte($start)) {
            return $end->addDay()->utc();
        }

        return $now->lte($end) ? $end->utc() : null;
    }

    private function unreadMessages(User $user)
    {
        $service = app(DiverTextService::class);
        $query = ChatMessage::whereIn('conversation_id', $service->visible($user)->select('chat_conversations.id'))
            ->where('created_at', '>=', $this->start())->where('created_at', '<=', now()->subMinutes(5));
        $service->unread($query, $user);

        return $query;
    }

    private function weeklyContent(User $user, CarbonImmutable $end): array
    {
        $start = $end->subWeek();
        $rankings = function ($before) use ($user) {
            return EmployeeFormResponse::whereNotNull('employee_id')->where('points', '>', 0)->where('created_at', '<', $before)
                ->when($user->role === 'team_leader', fn ($q) => $q->whereIn('employee_id', app(TeamLeaderWorkspaceService::class)->members($user)->select('users.id')))
                ->select('employee_id')->selectRaw('SUM(points) as total')->groupBy('employee_id')->orderByDesc('total')->orderBy('employee_id')->get();
        };
        $current = $rankings($end);
        $previous = $rankings($start);
        $earned = (int) EmployeeFormResponse::where('employee_id', $user->id)->where('created_at', '>=', $start)->where('created_at', '<', $end)->sum('points');
        $rank = $current->search(fn ($row) => $row->employee_id === $user->id);
        $oldRank = $previous->search(fn ($row) => $row->employee_id === $user->id);
        $range = $start->setTimezone(config('workplace-email.timezone'))->format('M j').'–'.$end->subSecond()->setTimezone(config('workplace-email.timezone'))->format('M j, Y');
        $body = "Week: {$range}\nPoints earned this week: {$earned}\n";
        $body .= $user->role === 'team_leader' ? 'The leaderboard below covers agents in your assigned teams.' : ($rank === false ? 'You have no ranking points in this leaderboard yet.' : 'Your position: #'.($rank + 1).' · Total points: '.$current[$rank]->total);
        if ($rank !== false && $oldRank !== false) {
            $body .= "\nPosition change: ".($oldRank === $rank ? 'unchanged' : (($oldRank > $rank ? 'up ' : 'down ').abs($oldRank - $rank)));
        }
        if (in_array($user->role, ['admin', 'team_leader'])) {
            $top = $current->take(5);
            $names = User::whereIn('id', $top->pluck('employee_id'))->pluck('name', 'id');
            $body .= "\n\n".($user->role === 'team_leader' ? 'Your teams — top 5' : 'Company top 5');
            foreach ($top as $index => $row) {
                $body .= "\n".($index + 1).'. '.($names[$row->employee_id] ?? 'Former employee').' — '.$row->total.' points';
            }
            if ($top->isEmpty()) {
                $body .= "\nNo ranking points yet.";
            }
        }

        return ['Your weekly ranking progress', $body];
    }
}
