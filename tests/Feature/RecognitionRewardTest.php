<?php

namespace Tests\Feature;

use App\Models\AssessmentNotification;
use App\Models\AttendanceRecord;
use App\Models\Campaign;
use App\Models\RecognitionAward;
use App\Models\Team;
use App\Models\TeamLeaderAssignment;
use App\Models\TeamMember;
use App\Models\User;
use App\Services\RecognitionRewardService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class RecognitionRewardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_attendance_milestones_are_awarded_once_and_notified(): void
    {
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);

        foreach (range(1, 5) as $day) {
            AttendanceRecord::create([
                'user_id' => $employee->id,
                'attendance_date' => now()->subDays($day)->toDateString(),
                'status' => 'present',
                'time_in' => now()->subDays($day)->setTime(8, 0),
                'time_out' => now()->subDays($day)->setTime(17, 0),
            ]);
        }

        $service = app(RecognitionRewardService::class);
        $this->assertSame(1, $service->sync($employee));
        $this->assertSame(0, $service->sync($employee));

        $this->assertDatabaseHas('recognition_awards', [
            'recipient_id' => $employee->id,
            'source_key' => 'automatic:attendance-starter',
            'reward_points' => 10,
        ]);
        $this->assertDatabaseCount('recognition_awards', 1);
        $this->assertTrue(AssessmentNotification::where('recipient_id', $employee->id)->where('type', 'recognition')->exists());
    }

    public function test_admin_can_award_a_commendation_and_employee_can_view_it(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active', 'name' => 'Jamie Agent']);

        $this->actingAs($admin)->post('/recognition', [
            'request_key' => (string) Str::uuid(),
            'recipient_id' => $employee->id,
            'category' => 'commendation',
            'campaign_id' => null,
            'title' => 'Customer Hero',
            'description' => 'Handled a difficult customer with patience and clarity.',
            'reward_points' => 25,
        ])->assertRedirect();

        $award = RecognitionAward::where('recipient_id', $employee->id)->firstOrFail();
        $this->assertSame($admin->id, $award->awarded_by);
        $this->assertDatabaseHas('activity_logs', ['category' => 'recognition', 'subject_id' => $employee->id]);
        $this->assertDatabaseHas('assessment_notifications', ['recipient_id' => $employee->id, 'type' => 'recognition']);

        $this->actingAs($employee)->get('/recognition')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('recognition')
            ->where('canManage', false)
            ->has('myAwards', 1)
            ->where('myAwards.0.title', 'Customer Hero')
        );
    }

    public function test_team_leader_can_only_recognize_members_of_an_assigned_team(): void
    {
        $leader = User::factory()->create(['role' => 'team_leader', 'status' => 'active']);
        $member = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $outsider = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $campaign = Campaign::create(['name' => 'Customer Care', 'abbreviation' => 'CC', 'is_active' => true]);
        $team = Team::create(['name' => 'Care Team', 'campaign_id' => $campaign->id]);
        TeamLeaderAssignment::create(['team_id' => $team->id, 'user_id' => $leader->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $member->id]);

        $payload = [
            'request_key' => (string) Str::uuid(),
            'category' => 'campaign_recognition',
            'campaign_id' => $campaign->id,
            'title' => 'Campaign Champion',
            'description' => 'Consistently supported the campaign.',
            'reward_points' => 20,
        ];

        $this->actingAs($leader)->post('/recognition', [...$payload, 'recipient_id' => $outsider->id])->assertForbidden();
        $this->actingAs($leader)->post('/recognition', [...$payload, 'request_key' => (string) Str::uuid(), 'recipient_id' => $member->id])->assertRedirect();

        $this->assertDatabaseHas('recognition_awards', ['recipient_id' => $member->id, 'campaign_id' => $campaign->id]);
        $this->assertDatabaseMissing('recognition_awards', ['recipient_id' => $outsider->id]);
    }
}
