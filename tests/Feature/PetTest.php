<?php

namespace Tests\Feature;

use App\Models\PerformanceReview;
use App\Models\User;
use App\Models\VillagePet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PetTest extends TestCase
{
    use RefreshDatabase;

    private const URL = '/mini-games/pets';

    private function action(string $action, array $data = []): TestResponse
    {
        return $this->postJson(self::URL.'/action', ['action' => $action, ...$data]);
    }

    private function adopt(string $role = 'agent'): User
    {
        $user = User::factory()->create(['role' => $role, 'status' => 'active']);
        $this->actingAs($user);
        $this->action('adopt', ['name' => 'Pip', 'species' => 'fox', 'coins' => 9000])
            ->assertOk()->assertJsonPath('pet.coins', 0)->assertJsonPath('pet.listed', false);

        return $user;
    }

    public function test_pet_care_is_independent_capped_and_rest_safe(): void
    {
        $user = $this->adopt();
        $this->action('care', ['resume' => true])->assertExactJson(['food' => 60, 'water' => 60]);
        $this->action('feed')->assertJsonPath('needs.food', 100)->assertJsonPath('needs.water', 60)->assertJsonPath('pet.bond', 1);
        $this->action('feed', ['food' => 0])->assertUnprocessable();
        $this->action('drink')->assertJsonPath('needs.water', 100)->assertJsonPath('pet.bond', 2);
        $this->action('drink')->assertUnprocessable();
        $this->travel(3)->days();
        $this->action('care')->assertExactJson(['food' => 100, 'water' => 100]);
        $this->travel(45)->seconds();
        $this->action('care', ['resume' => true])->assertExactJson(['food' => 100, 'water' => 100]);
        for ($i = 0; $i < 20; $i++) {
            $this->travel(30)->seconds();
            $this->action('care')->assertOk();
        }
        $this->action('care')->assertExactJson(['food' => 90, 'water' => 87]);
        $this->action('feed')->assertUnprocessable();
        $this->action('drink')->assertJsonPath('needs.water', 100)->assertJsonPath('pet.bond', 3);
        $this->travel(60)->seconds();
        $this->action('care')->assertJsonPath('food', 89);
        $this->action('feed')->assertJsonPath('pet.bond', 4)->assertJsonPath('needs.food', 100);
        VillagePet::where('user_id', $user->id)->update(['food_seconds' => 5, 'water_seconds' => 5]);
        $this->travel(30)->seconds();
        $this->action('care')->assertExactJson(['food' => 0, 'water' => 0]);
        foreach (['feed' => 'food', 'drink' => 'water'] as $action => $meter) {
            foreach ([40, 80, 100] as $level) {
                $this->action($action)->assertJsonPath('needs.'.$meter, $level)->assertJsonPath('pet.bond', 4);
            }
            $this->action($action)->assertUnprocessable();
        }
    }

    public function test_access_and_daily_limit_use_manila_midnight(): void
    {
        $this->travelTo(now('UTC')->setTime(15, 59));
        $this->get(self::URL)->assertRedirect('/login');
        $this->actingAs(User::factory()->create(['role' => 'accounting', 'status' => 'active']));
        $this->action('daily')->assertForbidden();
        $this->adopt('admin');
        $this->action('adopt', ['species' => 'cat', 'name' => 'New'])->assertUnprocessable();
        $this->action('daily')->assertJsonPath('pet.coins', 5);
        $this->action('daily')->assertUnprocessable();
        $this->travel(2)->minutes();
        $this->action('daily')->assertJsonPath('pet.coins', 10);
        $this->action('feed')->assertJsonPath('pet.bond', 1);
        $this->action('feed')->assertUnprocessable();
        $this->action('play')->assertJsonPath('pet.bond', 2);
    }

    public function test_rewards_use_only_own_finalized_whole_appointment_counts_once(): void
    {
        $user = $this->adopt();
        $manager = User::factory()->create(['role' => 'admin']);
        $kpi = ['name' => 'Appointments Set', 'target' => '100', 'actual' => '12'];
        foreach (['12', '3', '85%', '-2', '3.2', '2', '27', '7', '4'] as $index => $actual) {
            $row = ['name' => $index === 5 ? 'Attendance' : 'Appointments', 'actual' => $actual];
            PerformanceReview::create([
                'employee_id' => $index === 6 ? $manager->id : $user->id, 'reviewer_id' => $manager->id,
                'period_month' => now()->startOfMonth()->subMonths($index), 'overall_rating' => 5,
                'status' => $index === 1 ? 'draft' : 'finalized',
                'kpis' => $index === 0 ? [$kpi] : ($index === 7 ? [$row, $kpi] : [$row]),
            ]);
        }
        $this->action('appointments', ['count' => 500])->assertOk()->assertJsonPath('pet.coins', 160)->assertJsonPath('appointments', 0);
        $this->action('appointments')->assertUnprocessable();
        $this->action('daily')->assertJsonPath('pet.coins', 165);
    }

    public function test_ball_purchases_switch_designs_and_preserve_legacy_ownership(): void
    {
        $user = $this->adopt();
        $pet = VillagePet::where('user_id', $user->id)->firstOrFail();
        $pet->coins = 20;
        $pet->owned = [...$pet->owned, 'ball'];
        $pet->equipped = [...$pet->equipped, 'ball' => [155, 135]];
        $pet->save();
        $beach = ['category' => 'Balls', 'item' => 'ball'];
        $this->action('buy', $beach)->assertUnprocessable();
        $this->action('buy', ['category' => 'Balls', 'item' => 'soccer'])
            ->assertJsonPath('pet.coins', 10)->assertJsonPath('pet.equipped.soccer', [])->assertJsonMissingPath('pet.equipped.ball');
        $this->action('equip', $beach)->assertJsonPath('pet.coins', 10)
            ->assertJsonPath('pet.equipped.ball', [])->assertJsonMissingPath('pet.equipped.soccer');
        $this->action('remove', $beach)->assertJsonMissingPath('pet.equipped.ball');
    }

    public function test_admin_uses_every_category_without_purchasing_or_spending_coins(): void
    {
        $this->adopt('admin');
        $starter = VillagePet::sole()->owned;
        $this->get(self::URL)->assertInertia(fn ($page) => $page->where('initial.allUnlocked', true));
        foreach (config('pets.shop') as $category => $items) {
            foreach ($items as $id => $item) {
                if ($item[1] > 0) {
                    $this->action('equip', ['category' => $category, 'item' => $id])
                        ->assertOk()->assertJsonPath('pet.equipped.'.$id, array_slice($item, 2))
                        ->assertJsonPath('pet.coins', 0)->assertJsonPath('pet.owned', $starter);
                    break;
                }
            }
        }
        $chair = ['category' => 'Furniture', 'item' => 'chair'];
        $this->action('buy', $chair)->assertJsonPath('pet.coins', 0)->assertJsonPath('pet.owned', $starter);
        $this->action('equip', $chair + ['x' => 52, 'y' => 110])->assertJsonPath('pet.equipped.chair', [52, 110]);
        $this->action('equip', $chair + ['x' => -1])->assertUnprocessable();
        $this->action('remove', $chair)->assertJsonMissingPath('pet.equipped.chair');
        $this->action('equip', ['category' => 'Hats', 'item' => 'unknown'])->assertUnprocessable();
    }

    public function test_free_equipment_follows_the_role_and_paid_items_are_preserved(): void
    {
        $user = $this->adopt();
        $bow = ['category' => 'Hats', 'item' => 'bow'];
        $tux = ['category' => 'Clothes', 'item' => 'tux'];
        $this->action('equip', $tux + ['allUnlocked' => true, 'role' => 'admin'])->assertUnprocessable();
        VillagePet::where('user_id', $user->id)->update(['coins' => 25]);
        $this->action('buy', $bow)->assertJsonPath('allUnlocked', false)->assertJsonPath('pet.coins', 15);
        $user->update(['role' => 'admin']);
        $this->action('equip', $tux)->assertJsonPath('allUnlocked', true)->assertJsonPath('pet.coins', 15);
        $this->action('profile', ['name' => 'Pip', 'listed' => true])->assertJsonPath('pet.equipped.tux', []);
        $other = $this->adopt();
        $this->getJson(self::URL.'/village')->assertJsonPath('homes.0.equipped.tux', []);
        $user->update(['role' => 'agent']);
        $this->actingAs($other)->getJson(self::URL.'/village')->assertJsonMissingPath('homes.0.equipped.tux');
        $this->actingAs($user)->get(self::URL)->assertInertia(fn ($page) => $page->where('initial.allUnlocked', false)
            ->missing('initial.pet.equipped.tux')->where('initial.pet.equipped.bow', [])->where('initial.pet.coins', 15));
        $this->postJson(self::URL.'/park', ['visit' => (string) \Illuminate\Support\Str::uuid(), 'action' => 'join'])
            ->assertOk()->assertJsonMissingPath('players.0.equipped.tux')->assertJsonPath('players.0.equipped.bow', []);
        $this->action('equip', $tux)->assertUnprocessable();
        $this->action('buy', $tux)->assertUnprocessable();
        $this->action('equip', $bow)->assertJsonPath('pet.coins', 15);
    }

    public function test_store_checks_ownership_balance_coordinates_and_persists_changes(): void
    {
        $user = $this->adopt('team_leader');
        $hat = ['item' => 'bow', 'category' => 'Hats', 'price' => 0];
        $this->action('buy', $hat)->assertUnprocessable();
        $this->action('equip', $hat)->assertUnprocessable();
        $this->action('buy', ['item' => 'bogus', 'category' => 'Hats'])->assertUnprocessable();
        VillagePet::where('user_id', $user->id)->update(['coins' => 50]);
        $this->action('buy', $hat)->assertJsonPath('pet.coins', 40)->assertJsonMissingPath('pet.equipped.sprout');
        $this->action('buy', $hat)->assertUnprocessable();
        $this->action('remove', $hat)->assertJsonMissingPath('pet.equipped.bow');
        $this->action('equip', $hat)->assertJsonPath('pet.coins', 40);
        $chair = ['item' => 'chair', 'category' => 'Furniture'];
        $this->action('buy', $chair)->assertJsonPath('pet.coins', 20);
        $this->action('equip', $chair + ['x' => -1])->assertUnprocessable();
        $this->action('equip', $chair + ['x' => 50, 'y' => 123])->assertJsonPath('pet.equipped.chair', [50, 123]);
        $this->withoutVite()->actingAs($user->fresh())->get(self::URL)->assertOk()
            ->assertInertia(fn ($page) => $page->component('pets')->where('initial.pet.equipped.chair', [50, 123])->where('initial.pet.equipped.bow', [])->where('initial.pet.coins', 20));
    }

    public function test_visits_are_opt_in_and_keep_rewards_private(): void
    {
        $admin = $this->adopt('admin');
        $id = VillagePet::first()->id;
        $agent = $this->adopt();
        $this->getJson(self::URL.'/village')->assertJsonCount(0, 'homes');
        $this->action('visit', ['home' => $id])->assertNotFound();
        $this->actingAs($admin);
        $this->action('profile', ['name' => 'Sky', 'listed' => true, 'coins' => 999])->assertJsonPath('pet.coins', 0);
        $this->actingAs($agent)->getJson(self::URL.'/village')->assertJsonPath('homes.0.name', 'Sky')
            ->assertJsonMissingPath('homes.0.coins')->assertJsonMissingPath('homes.0.claims')->assertJsonMissingPath('homes.0.owned');
        $this->action('visit', ['home' => $id])->assertJsonPath('pet.bond', 1);
        $this->action('visit', ['home' => $id])->assertUnprocessable();
        $this->assertSame(0, VillagePet::find($id)->bond);
    }
}
