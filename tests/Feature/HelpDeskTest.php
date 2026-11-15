<?php

namespace Tests\Feature;

use App\Models\HelpDeskReply;
use App\Models\HelpDeskTicket;
use App\Models\User;
use App\Services\HelpDeskSlaService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class HelpDeskTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_employee_can_submit_an_urgent_ticket_with_a_service_deadline(): void
    {
        Carbon::setTestNow('2026-11-10 09:00:00');
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $it = User::factory()->create(['role' => 'it_support', 'status' => 'active']);
        $accountant = User::factory()->create(['role' => 'accounting', 'status' => 'active']);

        $this->actingAs($employee)->post('/help-desk', [
            'request_key' => (string) Str::uuid(),
            'category' => 'it',
            'priority' => 'urgent',
            'subject' => 'Headset is not detected',
            'description' => 'The workstation does not detect the USB headset after reconnecting it.',
        ])->assertRedirect();

        $ticket = HelpDeskTicket::firstOrFail();
        $this->assertSame('HD-2026-000001', $ticket->ticket_number);
        $this->assertTrue($ticket->service_due_at->equalTo(now()->addHours(4)));
        $this->assertDatabaseHas('assessment_notifications', ['recipient_id' => $admin->id, 'type' => 'help_desk']);
        $this->assertDatabaseHas('assessment_notifications', ['recipient_id' => $it->id, 'type' => 'help_desk']);
        $this->assertDatabaseMissing('assessment_notifications', ['recipient_id' => $accountant->id, 'type' => 'help_desk']);
        $this->assertDatabaseHas('activity_logs', ['category' => 'help_desk', 'subject_id' => $employee->id]);
    }

    public function test_department_staff_are_restricted_to_their_own_queue(): void
    {
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $accountant = User::factory()->create(['role' => 'accounting', 'status' => 'active']);
        $it = User::factory()->create(['role' => 'it_support', 'status' => 'active']);
        $ticket = $this->ticket($employee, 'it');
        $payload = ['status' => 'in_progress', 'priority' => 'normal', 'assigned_to' => $it->id, 'resolution_summary' => null];

        $this->actingAs($accountant)->patch('/help-desk/'.$ticket->id, $payload)->assertForbidden();
        $this->actingAs($it)->patch('/help-desk/'.$ticket->id, $payload)->assertRedirect();

        $this->assertDatabaseHas('help_desk_tickets', ['id' => $ticket->id, 'status' => 'in_progress', 'assigned_to' => $it->id]);
    }

    public function test_internal_notes_are_hidden_from_the_requesting_employee(): void
    {
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $ticket = $this->ticket($employee, 'hr');

        $this->actingAs($admin)->post('/help-desk/'.$ticket->id.'/replies', ['message' => 'Confirm with HR before answering.', 'is_internal' => true])->assertRedirect();
        $this->assertTrue(HelpDeskReply::firstOrFail()->is_internal);

        $this->actingAs($employee)->get('/help-desk?scope=mine')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('help-desk')
            ->has('tickets.data', 1)
            ->has('tickets.data.0.replies', 0)
        );

        $this->actingAs($admin)->get('/help-desk?scope=queue')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('tickets.data.0.replies', 1)
            ->where('tickets.data.0.replies.0.is_internal', true)
        );
    }

    public function test_deadline_monitor_notifies_the_assigned_service_owner_once(): void
    {
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $it = User::factory()->create(['role' => 'it_support', 'status' => 'active']);
        $ticket = $this->ticket($employee, 'it', ['assigned_to' => $it->id, 'service_due_at' => now()->subMinute()]);

        $service = app(HelpDeskSlaService::class);
        $this->assertSame(1, $service->alert());
        $this->assertSame(0, $service->alert());
        $this->assertDatabaseHas('assessment_notifications', ['recipient_id' => $it->id, 'type' => 'help_desk', 'title' => 'Help desk ticket overdue']);
    }

    private function ticket(User $employee, string $category, array $overrides = []): HelpDeskTicket
    {
        $ticket = HelpDeskTicket::create([
            'request_key' => (string) Str::uuid(),
            'requester_id' => $employee->id,
            'category' => $category,
            'priority' => 'normal',
            'status' => 'open',
            'subject' => 'Support request',
            'description' => 'Please assist with this support request.',
            'service_due_at' => now()->addDay(),
            ...$overrides,
        ]);
        $ticket->update(['ticket_number' => 'HD-'.now()->format('Y').'-'.str_pad((string) $ticket->id, 6, '0', STR_PAD_LEFT)]);

        return $ticket->fresh();
    }
}
