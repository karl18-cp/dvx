<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\VillagePet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PetParkTest extends TestCase
{
    use RefreshDatabase;

    private function visitor(string $role): User
    {
        $user = User::factory()->create(['status' => 'active', 'role' => $role]);
        $this->actingAs($user)->postJson('/mini-games/pets/action', ['action' => 'adopt', 'species' => 'cat', 'name' => $role])->assertOk();

        return $user;
    }

    private function sendAction(User $user, string $visit, string $action, array $data = []): TestResponse
    {
        return $this->actingAs($user)->postJson('/mini-games/pets/park', compact('visit', 'action') + $data);
    }

    public function test_shared_activities_gestures_and_private_homes(): void
    {
        $a = $this->visitor('agent');
        $b = $this->visitor('admin');
        $one = (string) Str::uuid();
        $two = (string) Str::uuid();
        $pet = VillagePet::where('user_id', $a->id)->firstOrFail();
        $pet->owned = [...$pet->owned, 'ball'];
        $pet->equipped = [...$pet->equipped, 'ball' => [155, 135]];
        $pet->save();
        $id = $this->sendAction($a, $one, 'join')->assertOk()->assertJsonCount(1, 'players')->json('me');
        $second = $this->sendAction($b, $two, 'join')->assertOk()->assertJsonCount(2, 'players')
            ->assertJsonPath('players.0.name', 'agent')->assertJsonPath('players.0.equipped.sprout', [])
            ->assertJsonPath('players.0.equipped.ball', [])->assertJsonMissingPath('players.0.equipped.bed')->assertJsonMissingPath('players.0.claims')
            ->assertJsonMissingPath('players.0.owned')->assertJsonMissingPath('players.0.owner_role')
            ->assertJsonMissingPath('players.0.coins')->assertJsonMissingPath('players.0.visit')->json('me');
        foreach (['slide', 'swing', 'bounce', 'move'] as $action) {
            $this->sendAction($a, $one, $action, ['from_x' => 100, 'from_y' => 150, 'x' => 123, 'y' => 155])->assertOk();
            $this->sendAction($b, $two, 'pulse')->assertJsonPath('players.0.activity', $action);
        }
        foreach (['wave', 'heart', 'ball'] as $action) {
            $this->sendAction($b, $two, $action, ['recipient' => $id])->assertOk();
            $this->sendAction($a, $one, 'pulse')->assertJsonPath('players.1.gesture', $action)->assertJsonPath('players.1.recipient', $id);
        }
        $this->sendAction($a, $one, 'heart', ['recipient' => $id])->assertUnprocessable();
        $this->sendAction($a, $one, 'move', ['x' => 554, 'y' => 175, 'from_x' => 500, 'from_y' => 150])->assertOk()->assertJsonPath('players.0.x', 554);
        $started = now()->getTimestampMs() - 650;
        $this->sendAction($a, $one, 'explore', ['from_x' => 540, 'from_y' => 182, 'started' => $started])->assertOk();
        $this->sendAction($b, $two, 'pulse')->assertJsonPath('players.0.activity', 'explore')
            ->assertJsonPath('players.0.started', $started)->assertJsonPath('players.0.x', 540)->assertJsonPath('players.0.y', 182);
        $this->sendAction($a, $one, 'move', ['x' => 555, 'y' => 175, 'from_x' => 123, 'from_y' => 150])->assertUnprocessable();
        $this->sendAction($b, $two, 'leave')->assertOk();
        $this->sendAction($a, $one, 'ball', ['recipient' => $second])->assertUnprocessable();
        $this->sendAction($a, $one, 'pulse')->assertJsonCount(1, 'players');
        $this->assertSame(0, VillagePet::where('user_id', $a->id)->first()->coins);
    }

    public function test_expired_visits_and_account_boundaries(): void
    {
        $a = $this->visitor('team_leader');
        $one = (string) Str::uuid();
        $two = (string) Str::uuid();
        $this->sendAction(User::factory()->create(['status' => 'active', 'role' => 'accounting']), $one, 'join')->assertForbidden();
        $this->sendAction(User::factory()->create(['status' => 'active', 'role' => 'agent']), $one, 'join')->assertNotFound();
        $this->sendAction($a, $one, 'join')->assertOk();
        $this->sendAction($a, $two, 'join')->assertOk();
        $this->sendAction($a, $one, 'leave')->assertOk();
        $this->sendAction($a, $two, 'pulse')->assertJsonCount(1, 'players');
        $this->travel(46)->seconds();
        $this->sendAction($a,$two,'pulse')->assertJsonPath('expired',true);
        $this->sendAction($this->visitor('agent'),$one,'join')->assertJsonCount(1,'players');
    }
}
