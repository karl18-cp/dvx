<?php

namespace App\Http\Controllers;

use App\Models\Campaign;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Inertia;

class CompanyDirectoryController extends Controller
{
    public function __invoke(Request $request)
    {
        $viewer = $request->user()->fresh();
        abort_unless($viewer?->hasPermission('directory.view'), 403);
        $canViewContacts = $viewer->hasPermission('directory.contacts.view');

        $users = User::query()
            ->where('status', 'active')
            ->with([
                'personalInformation:id,user_id,email,phone',
                'trainingCampaign:id,name,abbreviation',
                'teamMembership.team.campaign:id,name,abbreviation',
                'teamMembership.team.leaderAssignment.user:id,name,username,role,profile_photo_path',
                'ledTeamAssignments.team.campaign:id,name,abbreviation',
            ])
            ->orderBy('name')
            ->get()
            ->filter(fn (User $user) => $user->canAccessAccount())
            ->map(function (User $user) use ($viewer, $canViewContacts) {
                $memberTeam = $user->teamMembership?->team;
                $ledTeams = $user->ledTeamAssignments->pluck('team')->filter();
                $teams = collect([$memberTeam])->filter()->merge($ledTeams)->unique('id')->values();
                $campaigns = $teams->pluck('campaign')->filter();
                if ($campaigns->isEmpty() && $user->trainingCampaign) {
                    $campaigns->push($user->trainingCampaign);
                }
                $campaigns = $campaigns->unique('id')->values();
                $leader = $memberTeam?->leaderAssignment?->user;
                $showContact = $canViewContacts || $viewer->id === $user->id;

                return [
                    'id' => $user->id,
                    'name' => $user->name,
                    'username' => $user->username,
                    'role' => $user->role,
                    'role_label' => str($user->role)->replace('_', ' ')->title()->toString(),
                    'avatar' => $user->avatar,
                    'email' => $showContact ? ($user->personalInformation?->email ?: $user->email) : null,
                    'phone' => $showContact ? $user->personalInformation?->phone : null,
                    'teams' => $teams->map(fn ($team) => ['id' => $team->id, 'name' => $team->name])->all(),
                    'campaigns' => $campaigns->map(fn ($campaign) => ['id' => $campaign->id, 'name' => $campaign->name, 'abbreviation' => $campaign->abbreviation])->all(),
                    'reports_to' => $leader && $leader->id !== $user->id ? [[
                        'id' => $leader->id, 'name' => $leader->name, 'username' => $leader->username,
                        'role' => $leader->role, 'avatar' => $leader->avatar,
                    ]] : [],
                ];
            })->values();

        $campaigns = Campaign::query()->with(['teams:id,name,campaign_id', 'teams.leaderAssignment:id,team_id,user_id', 'teams.members:id,team_id,user_id'])
            ->orderBy('name')->get()->map(fn ($campaign) => [
                'id' => $campaign->id,
                'name' => $campaign->name,
                'abbreviation' => $campaign->abbreviation,
                'teams' => $campaign->teams->sortBy('name')->values()->map(fn ($team) => [
                    'id' => $team->id,
                    'name' => $team->name,
                    'leader_ids' => $team->leaderAssignment ? [$team->leaderAssignment->user_id] : [],
                    'member_ids' => $team->members->pluck('user_id')->values()->all(),
                ]),
            ]);

        return Inertia::render('company-directory', [
            'people' => $users,
            'campaigns' => $campaigns,
            'leadershipIds' => $users->whereIn('role', ['admin', 'manager'])->pluck('id')->values(),
            'canViewContacts' => $canViewContacts,
            'summary' => [
                'people' => $users->count(),
                'campaigns' => $campaigns->count(),
                'teams' => $campaigns->sum(fn ($campaign) => $campaign['teams']->count()),
                'leaders' => $users->where('role', 'team_leader')->count(),
            ],
        ]);
    }
}
