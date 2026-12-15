<?php

namespace App\Services;

use App\Models\ChatConversation;
use App\Models\Team;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

class DiverTextService
{
    public function teams(User $user): Builder
    {
        if ($user->role === 'team_leader') {
            return app(TeamLeaderWorkspaceService::class)->teams($user);
        }

        return Team::query()->when($user->role !== 'admin', fn ($q) => $q->where(fn ($q) => $q->whereHas('members', fn ($m) => $m->where('user_id', $user->id))->orWhereHas('leaderAssignment', fn ($m) => $m->where('user_id', $user->id))));
    }

    public function people(User $user): Builder
    {
        // Keep the people picker, direct-message authorization, and group-member
        // authorization on one source of truth. DiverText is company-wide, so a
        // team leader's management scope must not limit who they can message.
        // Failed trainee accounts and inactive employee accounts stay hidden.
        return User::query()
            ->where('users.status', 'active')
            ->where(function (Builder $query) {
                $query->where('users.role', '!=', 'trainee')
                    ->orWhereIn('users.training_status', ['in_training', 'graduated']);
            });
    }

    public function visible(User $user): Builder
    {
        return ChatConversation::where(function ($q) use ($user) {
            $q->where(fn ($q) => $q->where('type', 'direct')->where(fn ($q) => $q->where('first_user_id', $user->id)->orWhere('second_user_id', $user->id))
                ->when($user->role === 'team_leader', fn ($q) => $q->where(fn ($q) => $q->whereIn('first_user_id', $this->people($user)->select('users.id'))->orWhereIn('second_user_id', $this->people($user)->select('users.id')))))
                ->orWhere(fn ($q) => $q->where('type', 'team')->whereIn('team_id', $this->teams($user)->select('teams.id')))
                ->orWhere(fn ($q) => $q->where('type', 'group')->whereHas('members', fn ($members) => $members->where('users.id', $user->id)));
        });
    }

    public function unread(Builder $query, User $user): void
    {
        $query->where(fn ($q) => $q->where('sender_id', '!=', $user->id)->orWhereNull('sender_id'))
            ->whereRaw('chat_messages.id > COALESCE((SELECT last_read_message_id FROM chat_reads WHERE chat_reads.conversation_id = chat_messages.conversation_id AND chat_reads.user_id = ?), 0)', [$user->id]);
    }

    public function canManageGroupMembers(ChatConversation $room, User $user): bool
    {
        return $room->type === 'group' && in_array($user->role, ['admin', 'team_leader'], true);
    }

    public function rooms(User $user)
    {
        foreach ($this->teams($user)->get(['id']) as $team) {
            ChatConversation::firstOrCreate(['conversation_key' => 'team:'.$team->id], ['type' => 'team', 'team_id' => $team->id]);
        }

        return $this->visible($user)->with(['firstUser', 'secondUser', 'team.campaign', 'latestMessage.attachments'])->withCount(['members', 'messages as unread_count' => fn ($q) => $this->unread($q, $user)])->get()
            ->sortByDesc(fn ($room) => $room->latestMessage?->id ?? 0)->values()->map(fn ($room) => $this->room($room, $user));
    }

    public function room(ChatConversation $room, User $user): array
    {
        $peer = $room->first_user_id === $user->id ? $room->secondUser : $room->firstUser;

        $group = $room->type === 'group';
        $name = $room->type === 'team' ? $room->team->name : ($group ? $room->name : ($peer?->name ?? 'Former employee'));
        $subtitle = $room->type === 'team' ? ($room->team->campaign?->name ?? 'Team chat') : ($group ? ((int) ($room->members_count ?: $room->members()->count())).' members' : ($peer?->username ?? 'Direct message'));

        $latestBody = null;
        if ($room->latestMessage) {
            $room->latestMessage->loadMissing('attachments');
            $latestBody = trim($room->latestMessage->body);
            if ($latestBody === '') {
                $images = $room->latestMessage->attachments->where('type', 'image')->count();
                $audio = $room->latestMessage->attachments->where('type', 'audio')->count();
                $files = $room->latestMessage->attachments->where('type', 'file')->count();
                $latestBody = match (true) {
                    $images > 0 => $images === 1 ? 'Photo' : $images.' photos',
                    $audio > 0 => $audio === 1 ? 'Voice message' : $audio.' audio files',
                    $files > 0 => $files === 1 ? 'File' : $files.' files',
                    default => 'Attachment',
                };
            }
        }

        return ['id' => $room->id, 'type' => $room->type, 'name' => $name, 'subtitle' => $subtitle, 'avatar' => $room->type === 'direct' ? ($peer?->avatar ?? '') : '', 'can_send' => $room->type !== 'direct' || $peer?->status === 'active', 'can_manage_members' => $this->canManageGroupMembers($room, $user), 'unread_count' => (int) ($room->unread_count ?? 0), 'latest_message' => $room->latestMessage ? ['body' => mb_substr($latestBody, 0, 100), 'sender_name' => $room->latestMessage->sender_name, 'created_at' => $room->latestMessage->created_at] : null];
    }
}
