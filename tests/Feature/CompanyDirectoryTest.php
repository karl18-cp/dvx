<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\RolePermission;
use App\Models\Team;
use App\Models\TeamLeaderAssignment;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyDirectoryTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_directory_shows_reporting_structure_without_exposing_private_contacts(): void
    {
        $admin = User::factory()->create(['name' => 'A Admin', 'role' => 'admin', 'status' => 'active', 'email' => 'admin@divertexcorp.com']);
        $leader = User::factory()->create(['name' => 'L Leader', 'role' => 'team_leader', 'status' => 'active', 'email' => 'leader@divertexcorp.com']);
        $agent = User::factory()->create(['name' => 'Z Agent', 'role' => 'agent', 'status' => 'active', 'email' => 'agent@divertexcorp.com']);
        User::factory()->create(['name' => 'Inactive Person', 'role' => 'agent', 'status' => 'suspended']);
        $campaign = Campaign::create(['name' => 'Home Improvement', 'abbreviation' => 'HI']);
        $team = Team::create(['name' => 'Jungle', 'campaign_id' => $campaign->id]);
        TeamLeaderAssignment::create(['team_id' => $team->id, 'user_id' => $leader->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $agent->id]);

        $this->actingAs($agent)->get('/directory')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('company-directory')
            ->has('people', 3)
            ->where('canViewContacts', false)
            ->where('people.0.name', 'A Admin')
            ->where('people.0.email', null)
            ->where('people.1.name', 'L Leader')
            ->where('people.1.email', null)
            ->where('people.2.name', 'Z Agent')
            ->where('people.2.email', 'agent@divertexcorp.com')
            ->where('people.2.teams.0.name', 'Jungle')
            ->where('people.2.campaigns.0.name', 'Home Improvement')
            ->where('people.2.reports_to.0.id', $leader->id)
            ->where('campaigns.0.teams.0.leader_ids.0', $leader->id)
            ->where('campaigns.0.teams.0.member_ids.0', $agent->id));

        $this->actingAs($admin)->get('/directory')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('canViewContacts', true)
            ->where('people.2.email', 'agent@divertexcorp.com'));
    }

    public function test_directory_and_contact_visibility_follow_configurable_permissions(): void
    {
        $admin = User::factory()->create(['name' => 'M Admin', 'role' => 'admin', 'status' => 'active']);
        $agent = User::factory()->create(['name' => 'A Viewer', 'role' => 'agent', 'status' => 'active']);
        User::factory()->create(['name' => 'Z Other Employee', 'role' => 'agent', 'status' => 'active', 'email' => 'other@divertexcorp.com']);

        RolePermission::create(['role' => 'agent', 'permission' => 'directory.contacts.view', 'allowed' => true, 'updated_by' => $admin->id]);
        $this->actingAs($agent)->get('/directory')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('canViewContacts', true)
            ->where('people.2.email', 'other@divertexcorp.com'));

        RolePermission::updateOrCreate(
            ['role' => 'agent', 'permission' => 'directory.view'],
            ['allowed' => false, 'updated_by' => $admin->id],
        );
        $this->get('/directory')->assertForbidden();
    }
}
