<?php

namespace Tests\Feature;

use Tests\TestCase;

class GameRequestConcurrencyTest extends TestCase
{
    public function test_busy_game_requests_are_rejected_without_blocking_the_health_route(): void
    {
        $locks = [];
        try {
            for ($slot = 0; $slot < 4; $slot++) {
                $locks[] = $lock = fopen(storage_path("framework/game-request-{$slot}.lock"), 'c');
                $this->assertTrue(flock($lock, LOCK_EX | LOCK_NB));
            }

            $this->getJson('/mini-games/snapshot')->assertTooManyRequests()->assertHeader('Retry-After', '10');
            $this->get('/up')->assertOk();
        } finally {
            foreach ($locks as $lock) {
                fclose($lock);
            }
        }

        $this->getJson('/mini-games/snapshot')->assertUnauthorized();
    }
}
