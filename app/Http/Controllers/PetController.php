<?php

namespace App\Http\Controllers;

use App\Models\PerformanceReview;
use App\Models\User;
use App\Models\VillagePet;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class PetController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $this->player($request);

        return Inertia::render('pets', [
            'catalog' => config('pets'),
            'initial' => $this->state($user),
        ]);
    }

    private function player(Request $request): User
    {
        $user = $request->user();
        abort_unless($user?->canPlayMiniGames(), 403);

        return $user;
    }

    private function today(): string
    {
        return now('Asia/Manila')->toDateString();
    }

    private function allUnlocked(string $role): bool
    {
        return $role === 'admin';
    }

    // Admin access is temporary. Only purchases and starters survive a role change.
    private function equipment(VillagePet $pet, string $role): array
    {
        return $this->allUnlocked($role)
            ? $pet->equipped
            : array_intersect_key($pet->equipped, array_flip($pet->owned));
    }

    private function state(User $user): array
    {
        $pet = VillagePet::whereBelongsTo($user, 'owner')->first();

        return [
            'today' => $this->today(),
            'allUnlocked' => $this->allUnlocked($user->role),
            'needs' => $pet?->needs(),
            'appointments' => $pet ? array_sum($this->appointments($pet)) : 0,
            'pet' => $pet ? [
                ...$pet->only('name', 'species', 'listed', 'owned', 'coins', 'bond', 'claims'),
                'equipped' => $this->equipment($pet, $user->role),
            ] : null,
        ];
    }

    // The KPI actual is free text. Reject rates, targets, ambiguous duplicates and partial numbers.
    private function appointments(VillagePet $pet): array
    {
        $pending = [];
        $reviews = PerformanceReview::where('employee_id', $pet->user_id)
            ->where('status', 'finalized')
            ->where('period_month', '<', now('Asia/Manila')->startOfMonth()->addMonth()->toDateString())
            ->get(['period_month', 'kpis']);
        foreach ($reviews as $review) {
            $month = $review->period_month->format('Y-m');
            if (isset($pet->claims[$month])) {
                continue;
            }
            $rows = collect($review->kpis)->filter(fn ($row) => in_array(
                strtolower(trim($row['name'] ?? '')), ['appointments', 'appointments set', 'appointments booked'], true
            ));
            $actual = trim((string) ($rows->first()['actual'] ?? ''));
            if ($rows->count() === 1 && preg_match('/^[0-9]{1,6}$/D', $actual) && (int) $actual > 0) {
                $pending[$month] = (int) $actual;
            }
        }

        return $pending;
    }

    private function neighbors(User $user)
    {
        return VillagePet::where('listed', true)->where('user_id', '!=', $user->id)
            ->whereHas('owner', fn ($q) => $q->where('status', 'active')->whereIn('role', User::MINI_GAME_ROLES));
    }

    public function park(Request $request): JsonResponse
    {
        $user = $this->player($request);
        $data = $request->validate([
            'visit' => ['required', 'uuid'],
            'action' => ['required', Rule::in(['join', 'pulse', 'leave', 'explore', 'move', 'slide', 'swing', 'bounce', 'wave', 'heart', 'ball'])],
            'recipient' => ['required_if:action,wave,heart,ball', 'integer'],
            'x' => ['required_if:action,move', 'integer', 'between:22,554'],
            'y' => ['required_if:action,move', 'integer', 'between:143,225'],
            'started' => ['sometimes', 'integer', 'min:0'],
            'from_x' => ['required_if:action,explore,move,slide,swing,bounce', 'integer', 'between:0,576'],
            'from_y' => ['required_if:action,explore,move,slide,swing,bounce', 'integer', 'between:0,240'],
        ]);
        $action = $data['action'];
        $now = now()->getTimestampMs();
        $cutoff = $now - 16000;
        $pet = VillagePet::whereBelongsTo($user, 'owner')->firstOrFail(['id']);
        $mine = DB::table('pet_park_visits')->where('pet_id', $pet->id)->where('visit', $data['visit']);
        if ($action === 'leave') {
            $mine->delete();

            return response()->json(['left' => true]);
        }

        $present = VillagePet::query()
            ->join('pet_park_visits as v', 'v.pet_id', '=', 'village_pets.id')
            ->join('users as u', 'u.id', '=', 'village_pets.user_id')
            ->where('u.status', 'active')->whereIn('u.role', User::MINI_GAME_ROLES)
            ->where('v.seen', '>=', $cutoff);
        if ($action === 'join') {
            $x = 45 + ($pet->id * 97) % 486;
            $y = 166 + ($pet->id * 37) % 48;
            DB::table('pet_park_visits')->upsert([[
                'pet_id' => $pet->id, 'visit' => $data['visit'], 'seen' => $now,
                'activity' => 'explore', 'started' => $now, 'x' => $x, 'y' => $y,
                'from_x' => $x, 'from_y' => $y, 'gesture' => null, 'recipient' => null, 'sent' => null,
            ]], ['pet_id']);
            DB::table('pet_park_visits')->where('seen', '<', $cutoff)->delete();
        } else {
            $updates = ['seen' => $now];
            if (in_array($action, ['explore', 'move', 'slide', 'swing', 'bounce'], true)) {
                // Allow for a queued turn without accepting future or stale start times.
                $started = max($now - 10000, min($now, $data['started'] ?? $now));
                $updates += ['activity' => $action, 'started' => $started, 'from_x' => $data['from_x'], 'from_y' => $data['from_y']];
                if ($action === 'explore') {
                    $updates += ['x' => $data['from_x'], 'y' => $data['from_y']];
                } elseif ($action === 'move') {
                    $updates += ['x' => $data['x'], 'y' => $data['y']];
                }
            } elseif (in_array($action, ['wave', 'heart', 'ball'], true)) {
                $recipient = (int) $data['recipient'];
                $this->check($recipient !== $pet->id && (clone $present)->where('v.pet_id', $recipient)->exists(), 'Choose another pet currently in the park.');
                $updates += ['gesture' => $action, 'recipient' => $recipient, 'sent' => $now];
            }
            $mine->where('seen', '>=', $cutoff);
            if (! $mine->update($updates) && ! $mine->exists()) {
                return response()->json(['expired' => true]);
            }
        }

        $players = $present->orderBy('v.pet_id')->get([
            'v.pet_id as id', 'village_pets.name', 'village_pets.species', 'village_pets.equipped', 'u.name as owner',
            'village_pets.owned', 'u.role as owner_role',
            'v.activity', 'v.started', 'v.x', 'v.y', 'v.from_x', 'v.from_y', 'v.gesture', 'v.recipient', 'v.sent',
        ])->map(function (VillagePet $visitor) use ($now) {
            $view = $visitor->getAttributes();
            unset($view['owned'], $view['owner_role']);
            // Share only item IDs, including for older beach balls saved with room coordinates.
            $visible = array_intersect_key($this->equipment($visitor, $visitor->owner_role),
                config('pets.shop.Hats') + config('pets.shop.Clothes') + config('pets.shop.Glasses') + config('pets.shop.Balls'));
            $view['equipped'] = (object) array_fill_keys(array_keys($visible), []);
            if ($now - (int) $view['sent'] > 10000) {
                $view['gesture'] = $view['recipient'] = $view['sent'] = null;
            }

            return $view;
        });

        return response()->json(['me' => $pet->id, 'now' => $now, 'players' => $players]);
    }

    public function village(Request $request): JsonResponse
    {
        $user = $this->player($request);
        $pets = $this->neighbors($user)->with('owner:id,name,role')->orderBy('id')->simplePaginate(12);

        return response()->json([
            'more' => $pets->hasMorePages(),
            'homes' => $pets->getCollection()->map(fn (VillagePet $pet) => [
                ...$pet->only('id', 'name', 'species'),
                'equipped' => $this->equipment($pet, $pet->owner->role),
                'owner' => $pet->owner->name,
            ]),
        ]);
    }

    public function action(Request $request): JsonResponse
    {
        $user = $this->player($request);
        $action = $request->validate(['action' => ['required', Rule::in([
            'adopt', 'profile', 'daily', 'appointments', 'care', 'feed', 'drink', 'play', 'visit', 'buy', 'equip', 'remove',
        ])]])['action'];

        return DB::transaction(function () use ($request, $user, $action) {
            $user = User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            abort_unless($user->canPlayMiniGames(), 403);
            $pet = VillagePet::whereBelongsTo($user, 'owner')->lockForUpdate()->first();
            $today = $this->today();

            if ($action === 'adopt') {
                $this->check(! $pet, 'You already have a pet.');
                $data = $request->validate([
                    'name' => ['required', 'string', 'max:24'],
                    'species' => ['required', Rule::in(array_keys(config('pets.species')))],
                ]);
                $starter = [];
                foreach (config('pets.shop') as $items) {
                    foreach ($items as $id => $item) {
                        if ($item[1] === 0) {
                            $starter[$id] = array_slice($item, 2);
                        }
                    }
                }
                $pet = new VillagePet([...$data, 'user_id' => $user->id, 'owned' => array_keys($starter), 'equipped' => $starter, 'claims' => []]);
            } else {
                abort_unless($pet, 422, 'Adopt a pet first.');
                if ($action === 'care') {
                    $pet->tickCare($request->boolean('resume'));
                    $pet->save();

                    return response()->json($pet->needs());
                }
                if ($action === 'profile') {
                    $pet->fill($request->validate(['name' => ['required', 'string', 'max:24'], 'listed' => ['required', 'boolean']]));
                } elseif ($action === 'appointments') {
                    $pending = $this->appointments($pet);
                    $this->check(count($pending) > 0, 'No new finalized appointments to claim.');
                    $pet->coins += array_sum($pending) * config('pets.per_appointment');
                    $pet->claims = [...$pet->claims, ...array_fill_keys(array_keys($pending), $today)];
                } elseif (in_array($action, ['feed', 'drink'], true)) {
                    $key = $action === 'feed' ? 'food' : 'water';
                    $this->check($pet->needs()[$key] < config('pets.full_at'),
                        $key === 'food' ? 'Your pet is already full.' : 'Your pet has had enough water.');
                    $pet->replenish($key);
                    if (($pet->claims[$action] ?? null) !== $today) {
                        $pet->claims = [...$pet->claims, $action => $today];
                        $pet->bond++;
                    }
                } elseif (in_array($action, ['daily', 'play', 'visit'], true)) {
                    $this->check(($pet->claims[$action] ?? null) !== $today, 'Already claimed today.');
                    if ($action === 'visit') {
                        $id = $request->validate(['home' => ['required', 'integer']])['home'];
                        $this->neighbors($user)->findOrFail($id);
                    }
                    $pet->claims = [...$pet->claims, $action => $today];
                    if ($action === 'daily') {
                        $pet->coins += config('pets.daily');
                    } else {
                        $pet->bond++;
                    }
                } else {
                    $this->shop($request, $pet, $action, $user->role);
                }
            }
            $pet->save();

            return response()->json($this->state($user));
        });
    }

    private function shop(Request $request, VillagePet $pet, string $action, string $role): void
    {
        $category = $request->validate(['category' => ['required', 'string', Rule::in(array_keys(config('pets.shop')))]])['category'];
        $items = config('pets.shop')[$category];
        $id = $request->validate(['item' => ['required', 'string', Rule::in(array_keys($items))]])['item'];
        $item = $items[$id];
        $owned = in_array($id, $pet->owned, true);
        $unlocked = $this->allUnlocked($role);
        if ($action === 'buy' && ! $unlocked) {
            $this->check(! $owned, 'Already owned.');
            $this->check($pet->coins >= $item[1], 'You need more coins.');
            $pet->coins -= $item[1];
            $pet->owned = [...$pet->owned, $id];
        } else {
            $this->check($unlocked || $owned, 'Buy this item first.');
        }

        $equipped = $this->equipment($pet, $role);
        if ($action === 'remove') {
            unset($equipped[$id]);
        } elseif (isset($item[2])) {
            $pos = $request->validate([
                'x' => ['sometimes', 'required', 'integer', 'between:15,209'],
                'y' => ['sometimes', 'required', 'integer', $category === 'Wall art' ? 'between:25,78' : 'between:95,144'],
            ]);
            $equipped[$id] = [(int) ($pos['x'] ?? $item[2]), (int) ($pos['y'] ?? $item[3])];
        } else {
            $equipped = array_diff_key($equipped, $items);
            $equipped[$id] = [];
        }
        $pet->equipped = $equipped;
    }

    private function check(bool $condition, string $message): void
    {
        if (! $condition) {
            throw ValidationException::withMessages(['pet' => $message]);
        }
    }
}
