<?php

namespace Tests\Feature;

use App\Models\CompanyAsset;
use App\Models\CompanyAssetAssignment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class CompanyAssetTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_authorized_staff_can_register_assign_and_return_an_asset(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active']);

        $this->actingAs($admin)->post('/assets', $this->assetPayload())->assertRedirect();
        $asset = CompanyAsset::firstOrFail();
        $this->assertSame('available', $asset->status);

        $this->actingAs($admin)->post("/assets/{$asset->id}/assign", [
            'employee_id' => $employee->id,
            'expected_return_at' => now()->addMonth()->toDateString(),
            'assignment_notes' => 'Issued for daily operations.',
        ])->assertRedirect();
        $this->assertDatabaseHas('company_assets', ['id' => $asset->id, 'status' => 'assigned']);
        $this->assertDatabaseHas('company_asset_assignments', ['asset_id' => $asset->id, 'employee_id' => $employee->id, 'returned_at' => null]);
        $this->assertDatabaseHas('assessment_notifications', ['recipient_id' => $employee->id, 'type' => 'asset']);

        $this->actingAs($admin)->post("/assets/{$asset->id}/return", [
            'condition_at_return' => 'fair',
            'next_status' => 'maintenance',
            'return_notes' => 'Ear cushion needs replacement.',
        ])->assertRedirect();
        $this->assertDatabaseHas('company_assets', ['id' => $asset->id, 'status' => 'maintenance', 'condition' => 'fair']);
        $this->assertNotNull(CompanyAssetAssignment::firstOrFail()->returned_at);
        $this->assertDatabaseHas('activity_logs', ['category' => 'assets', 'subject_id' => $employee->id]);
    }

    public function test_employee_sees_only_currently_assigned_assets_and_not_other_employee_history(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $employee = User::factory()->create(['role' => 'agent', 'status' => 'active', 'name' => 'Current Holder']);
        $previous = User::factory()->create(['role' => 'agent', 'status' => 'active', 'name' => 'Previous Holder']);
        $other = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $asset = $this->asset($admin);
        CompanyAssetAssignment::create(['asset_id' => $asset->id, 'employee_id' => $previous->id, 'assigned_by' => $admin->id, 'assigned_at' => now()->subMonth(), 'returned_at' => now()->subWeek(), 'condition_at_assignment' => 'good', 'condition_at_return' => 'good']);
        CompanyAssetAssignment::create(['asset_id' => $asset->id, 'employee_id' => $employee->id, 'assigned_by' => $admin->id, 'assigned_at' => now(), 'condition_at_assignment' => 'good']);
        $asset->update(['status' => 'assigned']);
        $otherAsset = $this->asset($admin, ['asset_tag' => 'DVX-PC-002', 'serial_number' => 'SN-002', 'status' => 'assigned']);
        CompanyAssetAssignment::create(['asset_id' => $otherAsset->id, 'employee_id' => $other->id, 'assigned_by' => $admin->id, 'assigned_at' => now(), 'condition_at_assignment' => 'good']);

        $this->actingAs($employee)->get('/assets?scope=inventory')->assertOk()->assertInertia(fn (Assert $page) => $page
            ->component('company-assets')
            ->where('scope', 'mine')
            ->where('canManage', false)
            ->has('assets.data', 1)
            ->where('assets.data.0.asset_tag', 'DVX-PC-001')
            ->has('assets.data.0.assignments', 1)
            ->where('assets.data.0.assignments.0.employee.name', 'Current Holder')
        );
    }

    public function test_agents_cannot_modify_company_inventory(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $agent = User::factory()->create(['role' => 'agent', 'status' => 'active']);
        $asset = $this->asset($admin);

        $this->actingAs($agent)->post('/assets', $this->assetPayload(['asset_tag' => 'DVX-NEW-002']))->assertForbidden();
        $this->actingAs($agent)->post("/assets/{$asset->id}/assign", ['employee_id' => $agent->id])->assertForbidden();
        $this->assertDatabaseCount('company_asset_assignments', 0);
    }

    public function test_asset_updates_use_version_checks_and_assignment_status_is_workflow_controlled(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'status' => 'active']);
        $asset = $this->asset($admin);
        $payload = $this->assetPayload(['request_key' => $asset->request_key, 'status' => 'maintenance', 'version' => 1]);

        $this->actingAs($admin)->patch("/assets/{$asset->id}", $payload)->assertRedirect();
        $this->assertDatabaseHas('company_assets', ['id' => $asset->id, 'status' => 'maintenance', 'version' => 2]);
        $this->actingAs($admin)->patch("/assets/{$asset->id}", $payload)->assertSessionHasErrors('version');
    }

    private function asset(User $creator, array $overrides = []): CompanyAsset
    {
        return CompanyAsset::create([
            'request_key' => (string) Str::uuid(), 'asset_tag' => 'DVX-PC-001', 'category' => 'computer', 'name' => 'Operations Workstation',
            'brand' => 'Dell', 'model' => 'OptiPlex', 'serial_number' => 'SN-001', 'condition' => 'good', 'status' => 'available', 'created_by' => $creator->id,
            ...$overrides,
        ]);
    }

    private function assetPayload(array $overrides = []): array
    {
        return [
            'request_key' => (string) Str::uuid(), 'asset_tag' => 'DVX-PC-001', 'category' => 'computer', 'name' => 'Operations Workstation',
            'brand' => 'Dell', 'model' => 'OptiPlex', 'serial_number' => 'SN-001', 'condition' => 'good', 'status' => 'available',
            'purchase_date' => '2026-01-15', 'purchase_cost' => '35000.00', 'warranty_expires_at' => '2029-01-15', 'location' => 'Operations Floor', 'notes' => null,
            ...$overrides,
        ];
    }
}
