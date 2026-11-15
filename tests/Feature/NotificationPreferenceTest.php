<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotificationPreferenceTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_user_can_view_and_update_notification_preferences(): void
    {
        $user = User::factory()->create(['status' => 'active']);

        $this->actingAs($user)->get('/settings/notifications')
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('settings/notifications')
                ->where('preference.email_delivery', 'immediate')
                ->where('preference.quiet_hours_enabled', false));

        $this->put('/settings/notifications', [
            'email_delivery' => 'daily_digest',
            'quiet_hours_enabled' => true,
            'quiet_start' => '21:30',
            'quiet_end' => '06:30',
        ])->assertRedirect()->assertSessionHasNoErrors();

        $this->assertDatabaseHas('user_notification_preferences', [
            'user_id' => $user->id,
            'email_delivery' => 'daily_digest',
            'quiet_hours_enabled' => true,
            'quiet_start' => '21:30',
            'quiet_end' => '06:30',
            'timezone' => 'Asia/Manila',
        ]);
    }

    public function test_invalid_preference_and_matching_quiet_times_are_rejected(): void
    {
        $user = User::factory()->create(['status' => 'active']);

        $this->actingAs($user)->put('/settings/notifications', [
            'email_delivery' => 'never',
            'quiet_hours_enabled' => true,
            'quiet_start' => '22:00',
            'quiet_end' => '22:00',
        ])->assertSessionHasErrors(['email_delivery', 'quiet_end']);
    }
}
