<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\RecognitionAward;
use App\Models\User;
use App\Services\AssessmentNotificationService;
use App\Services\AuditLogService;
use App\Services\RecognitionRewardService;
use App\Services\RolePermissionService;
use App\Services\TeamLeaderWorkspaceService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RecognitionController extends Controller
{
    public function index(Request $request, RolePermissionService $permissions, RecognitionRewardService $rewards, TeamLeaderWorkspaceService $workspace): Response
    {
        $viewer = $request->user();
        abort_unless($permissions->can($viewer, 'recognition.view'), 403);
        $rewards->sync($viewer);

        $canManage = $permissions->can($viewer, 'recognition.manage');
        $recipientQuery = User::query()
            ->where('status', 'active')
            ->whereIn('role', ['admin', 'manager', 'qa_admin', 'accounting', 'team_leader', 'agent', 'trainee'])
            ->where(fn ($query) => $query->where('role', '!=', 'trainee')->orWhereIn('training_status', ['in_training', 'graduated']));
        if ($viewer->role === 'team_leader') {
            $recipientQuery->whereIn('id', $workspace->members($viewer)->select('users.id'));
        }

        $awards = RecognitionAward::query()->with(['recipient:id,name,username,role,profile_photo_path', 'awarder:id,name', 'campaign:id,name,abbreviation'])
            ->latest('awarded_at')->limit(150)->get();
        $myAwards = RecognitionAward::query()->with(['recipient:id,name,username,role,profile_photo_path', 'awarder:id,name', 'campaign:id,name,abbreviation'])
            ->where('recipient_id', $viewer->id)->latest('awarded_at')->get();

        $leaderboard = RecognitionAward::query()
            ->select('recipient_id', DB::raw('SUM(reward_points) as total_points'), DB::raw('COUNT(*) as award_count'))
            ->groupBy('recipient_id')->orderByDesc('total_points')->orderByDesc('award_count')->limit(20)->get();
        $leaders = User::query()->whereIn('id', $leaderboard->pluck('recipient_id'))->get()->keyBy('id');

        return Inertia::render('recognition', [
            'awards' => $awards,
            'myAwards' => $myAwards,
            'leaderboard' => $leaderboard->map(fn ($row) => [
                'recipient' => $leaders->get($row->recipient_id),
                'total_points' => (int) $row->total_points,
                'award_count' => (int) $row->award_count,
            ])->filter(fn ($row) => $row['recipient'])->values(),
            'recipients' => $canManage ? $recipientQuery->orderBy('name')->get(['id', 'name', 'username', 'role', 'profile_photo_path']) : [],
            'campaigns' => $canManage ? Campaign::query()->where('is_active', true)->orderBy('name')->get(['id', 'name', 'abbreviation']) : [],
            'canManage' => $canManage,
            'summary' => [
                'my_awards' => $myAwards->count(),
                'my_points' => $myAwards->sum('reward_points'),
                'company_awards' => RecognitionAward::query()->count(),
                'this_month' => RecognitionAward::query()->where('awarded_at', '>=', now()->startOfMonth())->count(),
            ],
        ]);
    }

    public function store(Request $request, RolePermissionService $permissions, TeamLeaderWorkspaceService $workspace, AssessmentNotificationService $notifications, AuditLogService $audit): RedirectResponse
    {
        $actor = $request->user();
        abort_unless($permissions->can($actor, 'recognition.manage'), 403);

        $data = $request->validate([
            'request_key' => ['required', 'uuid', 'unique:recognition_awards,request_key'],
            'recipient_id' => ['required', 'integer', Rule::exists('users', 'id')->where('status', 'active')],
            'category' => ['required', Rule::in(['badge', 'commendation', 'campaign_recognition'])],
            'campaign_id' => ['nullable', 'integer', Rule::exists('campaigns', 'id')->where('is_active', true), 'required_if:category,campaign_recognition'],
            'title' => ['required', 'string', 'max:150'],
            'description' => ['required', 'string', 'max:2000'],
            'reward_points' => ['required', 'integer', 'min:0', 'max:500'],
        ]);

        $recipient = User::query()->findOrFail($data['recipient_id']);
        if ($actor->role === 'team_leader') {
            abort_unless($workspace->members($actor)->whereKey($recipient->id)->exists(), 403);
            if (! empty($data['campaign_id'])) {
                abort_unless($workspace->teams($actor)->where('campaign_id', $data['campaign_id'])->exists(), 403);
            }
        }

        $presentation = match ($data['category']) {
            'commendation' => ['heart-handshake', 'rose'],
            'campaign_recognition' => ['sparkles', 'amber'],
            default => ['award', 'red'],
        };

        $award = RecognitionAward::query()->create([
            ...$data,
            'awarded_by' => $actor->id,
            'icon' => $presentation[0],
            'color' => $presentation[1],
            'awarded_at' => now(),
        ]);

        $audit->record($actor, 'recognition', 'Recognition awarded', $award, metadata: [
            'recipient_id' => $recipient->id,
            'category' => $award->category,
            'title' => $award->title,
            'reward_points' => $award->reward_points,
            'campaign_id' => $award->campaign_id,
        ], subjectId: $recipient->id);

        $notifications->createForUser($recipient, 'recognition:'.$award->id, 'recognition', 'You received recognition: '.$award->title, $award->description.' You earned '.$award->reward_points.' reward points.', '/recognition');

        return back()->with('success', 'Recognition awarded to '.$recipient->name.'.');
    }
}
