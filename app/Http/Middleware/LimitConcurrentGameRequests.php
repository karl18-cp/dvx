<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class LimitConcurrentGameRequests
{
    private const SLOTS = 4;

    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->is('mini-games/*') || $request->is('mini-games/pets', 'mini-games/call-state')) {
            return $next($request);
        }

        // File locks release automatically if PHP exits before the request completes.
        for ($slot = 0; $slot < self::SLOTS; $slot++) {
            $lock = @fopen(storage_path("framework/game-request-{$slot}.lock"), 'c');
            if ($lock === false) {
                continue;
            }
            try {
                if (flock($lock, LOCK_EX | LOCK_NB)) {
                    return $next($request);
                }
            } finally {
                fclose($lock);
            }
        }

        return response()->json([
            'message' => 'Games are busy. Try again in a few seconds.',
        ], 429, ['Retry-After' => '10', 'Cache-Control' => 'no-store']);
    }
}
