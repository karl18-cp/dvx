<?php

namespace App\Services;

use App\Models\AssessmentNotification;
use App\Models\HelpDeskTicket;

class HelpDeskSlaService
{
    public function alert(): int
    {
        $notifications = app(AssessmentNotificationService::class);
        $created = 0;

        HelpDeskTicket::query()->with(['requester', 'assignee'])->whereNotIn('status', ['resolved', 'closed'])
            ->where('service_due_at', '<=', now()->addHours(4))->chunkById(100, function ($tickets) use ($notifications, &$created) {
                foreach ($tickets as $ticket) {
                    $state = $ticket->service_due_at->isPast() ? 'overdue' : 'due-soon';
                    $recipients = collect([$ticket->assignee])->filter();
                    if ($recipients->isEmpty()) {
                        $recipients = app(HelpDeskRecipientService::class)->forCategory($ticket->category);
                    }
                    foreach ($recipients->unique('id') as $recipient) {
                        $before = AssessmentNotification::query()->where('deduplication_key', "help-desk:{$ticket->id}:sla:{$state}:{$recipient->id}")->exists();
                        $notifications->createForUser($recipient, "help-desk:{$ticket->id}:sla:{$state}:{$recipient->id}", 'help_desk', $state === 'overdue' ? 'Help desk ticket overdue' : 'Help desk deadline approaching', $ticket->ticket_number.' · '.$ticket->subject, '/help-desk?scope=queue');
                        $created += (int) ! $before;
                    }
                }
            });

        return $created;
    }
}
