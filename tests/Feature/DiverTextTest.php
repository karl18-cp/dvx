<?php

namespace Tests\Feature;

use App\Models\Campaign;
use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\Team;
use App\Models\TeamLeaderAssignment;
use App\Models\TeamMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class DiverTextTest extends TestCase
{
    use RefreshDatabase;

    private function person(string $role = 'agent'): User
    {
        return User::factory()->create(['role' => $role, 'status' => 'active']);
    }

    private function direct(User $first, User $second): int
    {
        return $this->actingAs($first)->postJson('/divertext/direct', ['user_id' => $second->id])->assertOk()->json('id');
    }

    private function message(int $room, string $body = 'Hello team'): int
    {
        return $this->postJson("/divertext/$room/messages", ['request_id' => Str::uuid(), 'body' => $body])->assertOk()->json('id');
    }

    public function test_direct_conversations_are_unique_and_private_even_from_admins(): void
    {
        $first = $this->person();
        $second = $this->person();
        $admin = $this->person('admin');
        $room = $this->direct($first, $second);
        $id = $this->message($room, 'Private hello');
        $this->assertSame($room, $this->direct($second, $first));
        $this->getJson("/divertext/$room/messages")->assertJsonPath('messages.0.body', 'Private hello');
        $this->actingAs($admin)->getJson("/divertext/$room/messages")->assertForbidden();
        $this->postJson("/divertext/$room/messages", ['request_id' => Str::uuid(), 'body' => 'No'])->assertForbidden();
        $this->patchJson("/divertext/$room/read", ['message_id' => $id])->assertForbidden();
        $this->getJson('/divertext/rooms')->assertExactJson([]);
        $this->assertDatabaseCount('chat_conversations', 1);
    }

    public function test_people_picker_lists_eligible_coworkers_for_direct_messages_and_groups(): void
    {
        $admin = $this->person('admin');
        $agent = $this->person();
        $leader = $this->person('team_leader');
        $trainee = User::factory()->create([
            'role' => 'trainee',
            'status' => 'active',
            'training_status' => 'in_training',
        ]);
        $inactive = User::factory()->create(['role' => 'agent', 'status' => 'suspended']);
        $failedTrainee = User::factory()->create([
            'role' => 'trainee',
            'status' => 'active',
            'training_status' => 'rejected',
        ]);

        $response = $this->actingAs($agent)->getJson('/divertext/people')->assertOk();
        $this->assertEqualsCanonicalizing(
            [$admin->id, $leader->id, $trainee->id],
            collect($response->json())->pluck('id')->all(),
        );

        $this->actingAs($admin)->getJson('/divertext/people?search='.urlencode($agent->name))
            ->assertOk()
            ->assertJsonCount(1)
            ->assertJsonPath('0.id', $agent->id);
        $this->actingAs($admin)->getJson('/divertext/people?search='.urlencode((string) $agent->username))
            ->assertOk()
            ->assertJsonFragment(['id' => $agent->id]);

        $this->actingAs($admin)->postJson('/divertext/direct', ['user_id' => $inactive->id])->assertNotFound();
        $this->postJson('/divertext/direct', ['user_id' => $failedTrainee->id])->assertNotFound();
    }

    public function test_team_chats_follow_membership_and_leadership_with_admin_access(): void
    {
        $campaign = Campaign::create(['name' => 'Chat campaign', 'abbreviation' => 'CHAT']);
        $team = Team::create(['name' => 'Support', 'campaign_id' => $campaign->id]);
        $member = $this->person();
        $leader = $this->person('team_leader');
        $admin = $this->person('admin');
        $other = $this->person();
        TeamMember::create(['team_id' => $team->id, 'user_id' => $member->id]);
        TeamLeaderAssignment::create(['team_id' => $team->id, 'user_id' => $leader->id]);
        $room = $this->actingAs($member)->getJson('/divertext/rooms')->assertOk()->json('0.id');
        $this->message($room);
        foreach ([$leader, $admin] as $user) {
            $this->actingAs($user)->getJson("/divertext/$room/messages")->assertOk();
        }
        $this->actingAs($other)->getJson("/divertext/$room/messages")->assertForbidden();
        TeamMember::where('user_id', $member->id)->delete();
        $this->actingAs($member)->getJson("/divertext/$room/messages")->assertForbidden();
        $this->getJson('/divertext/rooms')->assertExactJson([]);
        $this->getJson('/divertext/unread')->assertJsonPath('count', 0);
    }

    public function test_unread_is_per_recipient_and_read_cursor_never_moves_backwards(): void
    {
        $first = $this->person();
        $second = $this->person();
        $room = $this->direct($first, $second);
        $one = $this->message($room, 'First');
        $two = $this->message($room, 'Second');
        $this->getJson('/divertext/unread')->assertJsonPath('count', 0)->assertJsonPath('latest', null);
        $this->actingAs($second)->getJson('/divertext/unread')
            ->assertJsonPath('count', 2)
            ->assertJsonPath('latest.id', $two)
            ->assertJsonPath('latest.conversation_id', $room)
            ->assertJsonPath('latest.sender_name', $first->name)
            ->assertJsonPath('latest.body', 'Second')
            ->assertJsonPath('latest.room_name', $first->name);
        $this->getJson('/divertext/rooms')->assertJsonPath('0.unread_count', 2);
        $this->patchJson("/divertext/$room/read", ['message_id' => $two])->assertOk();
        $this->patchJson("/divertext/$room/read", ['message_id' => $one])->assertOk();
        $this->getJson('/divertext/unread')->assertJsonPath('count', 0);
        $this->actingAs($first);
        $this->message($room, 'Third');
        $this->actingAs($second)->getJson('/divertext/unread')->assertJsonPath('count', 1);
    }

    public function test_send_retries_are_idempotent_and_sender_cannot_be_forged(): void
    {
        $first = $this->person();
        $second = $this->person();
        $room = $this->direct($first, $second);
        $data = ['request_id' => Str::uuid(), 'body' => 'Once', 'sender_id' => $second->id];
        $this->postJson("/divertext/$room/messages", $data)->assertOk()->assertJsonPath('sender_id', $first->id);
        $this->postJson("/divertext/$room/messages", $data)->assertOk();
        $this->assertDatabaseCount('chat_messages', 1);
        $this->actingAs($second)->postJson("/divertext/$room/messages", $data)->assertForbidden();
    }

    public function test_members_can_send_up_to_five_private_photos_and_a_voice_recording(): void
    {
        config()->set('malware-scanning.driver', 'builtin');
        config()->set('malware-scanning.enabled', true);
        config()->set('malware-scanning.fail_closed', true);
        Storage::fake('local');
        $sender = $this->person();
        $recipient = $this->person();
        $outsider = $this->person();
        $room = $this->direct($sender, $recipient);

        $response = $this->post("/divertext/$room/messages", [
            'request_id' => (string) Str::uuid(),
            'body' => '',
            'photos' => [
                UploadedFile::fake()->image('one.jpg'),
                UploadedFile::fake()->image('two.png'),
            ],
            'audio' => UploadedFile::fake()->create('voice.mp3', 100, 'audio/mpeg'),
        ])->assertOk()->assertJsonCount(3, 'attachments');

        $this->assertDatabaseCount('chat_message_attachments', 3);
        $this->assertDatabaseHas('chat_message_attachments', ['type' => 'audio', 'mime_type' => 'audio/mpeg']);
        $attachment = $response->json('attachments.0');
        $this->actingAs($recipient)->get($attachment['url'])->assertOk();
        $this->actingAs($outsider)->get($attachment['url'])->assertForbidden();

        $this->actingAs($sender)->post("/divertext/$room/messages", [
            'request_id' => (string) Str::uuid(),
            'photos' => collect(range(1, 6))->map(fn ($number) => UploadedFile::fake()->image("$number.jpg"))->all(),
        ])->assertSessionHasErrors('photos');
        $this->assertDatabaseCount('chat_messages', 1);
    }

    public function test_members_can_send_scanned_documents_and_uploaded_audio_files(): void
    {
        config()->set('malware-scanning.driver', 'builtin');
        config()->set('malware-scanning.enabled', true);
        config()->set('malware-scanning.fail_closed', true);
        Storage::fake('local');
        $sender = $this->person();
        $recipient = $this->person();
        $room = $this->direct($sender, $recipient);

        $response = $this->post("/divertext/$room/messages", [
            'request_id' => (string) Str::uuid(),
            'files' => [
                UploadedFile::fake()->create('coaching-notes.pdf', 100, 'application/pdf'),
                UploadedFile::fake()->create('action-plan.docx', 100, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
                UploadedFile::fake()->create('call-recording.mp3', 100, 'audio/mpeg'),
            ],
        ])->assertOk()->assertJsonCount(3, 'attachments');

        $this->assertCount(2, collect($response->json('attachments'))->where('type', 'file'));
        $this->assertCount(1, collect($response->json('attachments'))->where('type', 'audio'));
        $this->assertDatabaseHas('chat_message_attachments', ['original_name' => 'coaching-notes.pdf', 'type' => 'file']);
        $this->assertDatabaseHas('chat_message_attachments', ['original_name' => 'action-plan.docx', 'type' => 'file']);
        $this->assertDatabaseHas('chat_message_attachments', ['original_name' => 'call-recording.mp3', 'type' => 'audio']);
        $this->actingAs($recipient)->get($response->json('attachments.0.url'))->assertOk();

        $this->actingAs($sender)->post("/divertext/$room/messages", [
            'request_id' => (string) Str::uuid(),
            'files' => collect(range(1, 6))->map(fn ($number) => UploadedFile::fake()->create("file-$number.pdf", 10, 'application/pdf'))->all(),
        ])->assertSessionHasErrors('files');

        $this->actingAs($sender)->post("/divertext/$room/messages", [
            'request_id' => (string) Str::uuid(),
            'files' => [UploadedFile::fake()->create('unsafe.exe', 10, 'application/octet-stream')],
        ])->assertSessionHasErrors('files.0');
    }

    public function test_messages_cannot_be_edited_or_unsent(): void
    {
        $sender = $this->person();
        $room = $this->direct($sender, $this->person());
        $messageId = $this->message($room, 'Permanent message');

        $this->patchJson("/divertext/$room/messages/$messageId", ['body' => 'Changed'])->assertNotFound();
        $this->deleteJson("/divertext/$room/messages/$messageId")->assertNotFound();

        $message = ChatMessage::findOrFail($messageId);
        try {
            $message->update(['body' => 'Changed internally']);
            $this->fail('Updating a DiverText message should throw an exception.');
        } catch (\LogicException $exception) {
            $this->assertSame('DiverText messages cannot be edited.', $exception->getMessage());
        }

        try {
            $message->delete();
            $this->fail('Deleting a DiverText message should throw an exception.');
        } catch (\LogicException $exception) {
            $this->assertSame('DiverText messages cannot be unsent.', $exception->getMessage());
        }

        $this->assertDatabaseHas('chat_messages', ['id' => $messageId, 'body' => 'Permanent message']);
    }

    public function test_history_pagination_preserves_order_without_skipping_messages(): void
    {
        $first = $this->person();
        $room = $this->direct($first, $this->person());
        for ($i = 1; $i <= 55; $i++) {
            ChatMessage::create(['request_id' => Str::uuid(), 'conversation_id' => $room, 'sender_id' => $first->id, 'sender_name' => $first->name, 'body' => "Message $i"]);
        }
        $data = $this->getJson("/divertext/$room/messages")->assertJsonCount(50, 'messages')->assertJsonPath('has_more', true)->assertJsonPath('messages.0.body', 'Message 6')->json();
        $this->getJson("/divertext/$room/messages?before=".$data['messages'][0]['id'])->assertJsonCount(5, 'messages')->assertJsonPath('has_more', false)->assertJsonPath('messages.0.body', 'Message 1');
        $this->getJson("/divertext/$room/messages?after=".$data['messages'][48]['id'])->assertJsonCount(1, 'messages')->assertJsonPath('messages.0.body', 'Message 55');
    }

    public function test_validation_inactive_accounts_and_foreign_read_cursor(): void
    {
        $this->getJson('/divertext/rooms')->assertUnauthorized();
        $first = $this->person();
        $peer = $this->person();
        $room = $this->direct($first, $peer);
        $this->postJson('/divertext/direct', ['user_id' => $first->id])->assertUnprocessable();
        $this->postJson("/divertext/$room/messages", ['request_id' => Str::uuid(), 'body' => ' '])->assertUnprocessable();
        $this->postJson("/divertext/$room/messages", ['request_id' => Str::uuid(), 'body' => str_repeat('a', 4001)])->assertUnprocessable();
        $foreign = $this->direct($first, $this->person());
        $foreignMessage = $this->message($foreign);
        $this->patchJson("/divertext/$room/read", ['message_id' => $foreignMessage])->assertUnprocessable();
        $peer->update(['status' => 'inactive']);
        $this->postJson("/divertext/$room/messages", ['request_id' => Str::uuid(), 'body' => 'Hello'])->assertUnprocessable();
        $this->actingAs($peer)->getJson('/divertext/rooms')->assertForbidden();
    }

    public function test_admin_can_create_a_private_custom_group_for_selected_members(): void
    {
        $admin = $this->person('admin');
        $first = $this->person();
        $second = $this->person();
        $outsider = $this->person();
        $room = $this->actingAs($admin)->postJson('/divertext/groups', [
            'name' => 'Client Readiness',
            'member_ids' => [$first->id, $second->id],
        ])->assertCreated()->assertJsonPath('type', 'group')->assertJsonPath('name', 'Client Readiness')->json('id');

        $this->assertDatabaseHas('chat_conversations', ['id' => $room, 'type' => 'group', 'created_by' => $admin->id]);
        $this->assertSame(3, ChatConversation::findOrFail($room)->members()->count());
        foreach ([$admin, $first, $second] as $member) {
            $this->actingAs($member)->getJson("/divertext/$room/messages")->assertOk();
        }
        $this->actingAs($outsider)->getJson("/divertext/$room/messages")->assertForbidden();
        $this->postJson('/divertext/groups', ['name' => 'Not allowed', 'member_ids' => [$first->id, $second->id]])->assertForbidden();
    }

    public function test_team_leader_can_add_active_people_from_across_the_company(): void
    {
        $campaign = Campaign::create(['name' => 'Groups campaign', 'abbreviation' => 'GRP']);
        $team = Team::create(['name' => 'Own team', 'campaign_id' => $campaign->id]);
        $leader = $this->person('team_leader');
        $first = $this->person();
        $second = $this->person();
        $other = $this->person();
        TeamLeaderAssignment::create(['team_id' => $team->id, 'user_id' => $leader->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $first->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $second->id]);

        $this->actingAs($leader)->postJson('/divertext/groups', ['name' => 'Own agents', 'member_ids' => [$first->id, $second->id]])->assertCreated();
        $this->postJson('/divertext/groups', ['name' => 'Cross team', 'member_ids' => [$first->id, $other->id]])->assertCreated();
    }

    public function test_group_creator_can_add_and_remove_members_without_leaving_the_group(): void
    {
        $admin = $this->person('admin');
        $first = $this->person();
        $second = $this->person();
        $replacement = $this->person();
        $room = $this->actingAs($admin)->postJson('/divertext/groups', [
            'name' => 'Managed group',
            'member_ids' => [$first->id, $second->id],
        ])->assertCreated()->assertJsonPath('can_manage_members', true)->json('id');

        $this->getJson("/divertext/$room/members")
            ->assertOk()
            ->assertJsonPath('creator_id', $admin->id)
            ->assertJsonCount(3, 'members');
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$second->id, $replacement->id]])
            ->assertOk()
            ->assertJsonPath('subtitle', '3 members');

        $conversation = ChatConversation::findOrFail($room);
        $this->assertEqualsCanonicalizing([$admin->id, $second->id, $replacement->id], $conversation->members()->pluck('users.id')->all());
        $this->actingAs($first)->getJson("/divertext/$room/messages")->assertForbidden();
        $this->actingAs($replacement)->getJson("/divertext/$room/messages")->assertOk();
    }

    public function test_group_management_requires_membership_and_a_manager_role(): void
    {
        $campaign = Campaign::create(['name' => 'Managed campaign', 'abbreviation' => 'MGR']);
        $team = Team::create(['name' => 'Managed team', 'campaign_id' => $campaign->id]);
        $leader = $this->person('team_leader');
        $first = $this->person();
        $second = $this->person();
        $outsider = $this->person();
        TeamLeaderAssignment::create(['team_id' => $team->id, 'user_id' => $leader->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $first->id]);
        TeamMember::create(['team_id' => $team->id, 'user_id' => $second->id]);
        $room = $this->actingAs($leader)->postJson('/divertext/groups', ['name' => 'Scoped group', 'member_ids' => [$first->id, $second->id]])->assertCreated()->json('id');

        $this->actingAs($first)->getJson("/divertext/$room/members")->assertForbidden();
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$leader->id, $second->id]])->assertForbidden();
        $this->actingAs($leader)->patchJson("/divertext/$room/members", ['member_ids' => [$first->id, $outsider->id]])->assertOk();
        $this->patchJson("/divertext/$room/members", ['member_ids' => []])->assertUnprocessable();
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$first->id]])->assertOk();
        $this->assertEqualsCanonicalizing([$leader->id, $first->id], ChatConversation::findOrFail($room)->members()->pluck('users.id')->all());
    }

    public function test_admins_and_team_leaders_can_manage_groups_created_by_another_member(): void
    {
        $creator = $this->person('admin');
        $admin = $this->person('admin');
        $leader = $this->person('team_leader');
        $outsider = $this->person('admin');
        $employee = $this->person();
        $room = $this->actingAs($creator)->postJson('/divertext/groups', [
            'name' => 'Shared group',
            'member_ids' => [$admin->id, $leader->id],
        ])->assertCreated()->json('id');

        $this->actingAs($outsider)->getJson("/divertext/$room/members")->assertForbidden();
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$creator->id]])->assertForbidden();

        $this->actingAs($admin)->getJson("/divertext/$room/members")->assertOk();
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$creator->id, $leader->id, $employee->id]])
            ->assertOk()->assertJsonPath('can_manage_members', true);

        $this->actingAs($leader)->getJson("/divertext/$room/members")->assertOk()->assertJsonCount(4, 'members');
        $this->patchJson("/divertext/$room/members", ['member_ids' => [$creator->id, $admin->id]])
            ->assertOk()->assertJsonPath('can_manage_members', true);
        $this->actingAs($employee)->getJson("/divertext/$room/messages")->assertForbidden();
        $this->assertEqualsCanonicalizing([$creator->id, $admin->id, $leader->id], ChatConversation::findOrFail($room)->members()->pluck('users.id')->all());
    }
}
