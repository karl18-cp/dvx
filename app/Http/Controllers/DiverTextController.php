<?php

namespace App\Http\Controllers;

use App\Models\ChatConversation;
use App\Models\ChatMessage;
use App\Models\ChatMessageAttachment;
use App\Models\User;
use App\Services\DiverTextService;
use App\Services\FileMalwareScanner;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class DiverTextController extends Controller
{
    public function __construct(private DiverTextService $chat) {}

    private function actor(Request $request): User
    {
        $user = $request->user()->fresh();
        abort_unless($user->canAccessAccount(), 403);

        return $user;
    }

    private function authorizeRoom(User $user, ChatConversation $conversation): void
    {
        abort_unless($this->chat->visible($user)->whereKey($conversation->id)->exists(), 403);
    }

    private function authorizeGroupManager(User $user, ChatConversation $conversation): void
    {
        $this->authorizeRoom($user, $conversation);
        abort_unless($conversation->type === 'group' && $conversation->created_by === $user->id, 403);
    }

    public function index(Request $request)
    {
        return Inertia::render('divertext', ['initialRooms' => $this->chat->rooms($this->actor($request))]);
    }

    public function rooms(Request $request)
    {
        return response()->json($this->chat->rooms($this->actor($request)));
    }

    public function unread(Request $request)
    {
        $user = $this->actor($request);
        $query = ChatMessage::whereIn('conversation_id', $this->chat->visible($user)->select('chat_conversations.id'));
        $this->chat->unread($query, $user);

        $latest = (clone $query)
            ->with(['sender:id,name,profile_photo_path', 'conversation'])
            ->latest('id')
            ->first();

        return response()->json([
            'count' => $query->count(),
            'latest' => $latest ? [
                ...$this->message($latest),
                'conversation_id' => $latest->conversation_id,
                'room_name' => $this->chat->room($latest->conversation, $user)['name'],
            ] : null,
        ])->header('Cache-Control', 'private, no-store');
    }

    public function people(Request $request)
    {
        $user = $this->actor($request);
        $data = $request->validate(['search' => ['nullable', 'string', 'max:100']]);
        $search = trim($data['search'] ?? '');
        $people = $this->chat->people($user)->where('users.id', '!=', $user->id)->when($search !== '', function ($q) use ($search) {
            $like = '%'.addcslashes($search, '%_\\').'%';
            $q->where(fn ($q) => $q->where('users.name', 'like', $like)->orWhere('users.username', 'like', $like));
        })->orderBy('users.name')->limit(50)->get(['users.id', 'users.name', 'users.username', 'users.role', 'users.profile_photo_path']);

        return response()->json($people->map(fn ($person) => $person->only(['id', 'name', 'username', 'role', 'avatar']))->values()->all());
    }

    public function start(Request $request)
    {
        $user = $this->actor($request);
        $data = $request->validate(['user_id' => ['required', 'integer', 'exists:users,id']]);
        abort_if((int) $data['user_id'] === $user->id, 422, 'Choose another employee.');
        $peer = User::query()
            ->where('status', 'active')
            ->where(fn ($query) => $query->where('role', '!=', 'trainee')->orWhereIn('training_status', ['in_training', 'graduated']))
            ->findOrFail($data['user_id']);
        abort_unless($this->chat->people($user)->whereKey($peer->id)->exists(), 403);
        $ids = [$user->id, $peer->id];
        sort($ids);
        $room = ChatConversation::firstOrCreate(['conversation_key' => 'direct:'.implode(':', $ids)], ['type' => 'direct', 'first_user_id' => $ids[0], 'second_user_id' => $ids[1]]);

        return response()->json($this->chat->room($room, $user));
    }

    public function group(Request $request)
    {
        $user = $this->actor($request);
        abort_unless(in_array($user->role, ['admin', 'team_leader'], true), 403);
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'member_ids' => ['required', 'array', 'min:2', 'max:49'],
            'member_ids.*' => ['required', 'integer', 'distinct', 'exists:users,id'],
        ]);
        $memberIds = collect($data['member_ids'])->map(fn ($id) => (int) $id)->reject(fn ($id) => $id === $user->id)->unique()->values();
        abort_if($memberIds->count() < 2, 422, 'Choose at least two coworkers.');
        $allowed = $this->chat->people($user)->whereIn('users.id', $memberIds)->pluck('users.id');
        abort_unless($allowed->count() === $memberIds->count(), 403);
        $room = DB::transaction(function () use ($user, $data, $memberIds) {
            $room = ChatConversation::create([
                'conversation_key' => 'group:'.Str::uuid(),
                'type' => 'group',
                'name' => trim($data['name']),
                'created_by' => $user->id,
            ]);
            $room->members()->attach($memberIds->push($user->id)->all());

            return $room;
        });

        return response()->json($this->chat->room($room->loadCount('members'), $user), 201);
    }

    public function members(Request $request, ChatConversation $conversation)
    {
        $user = $this->actor($request);
        $this->authorizeGroupManager($user, $conversation);

        return response()->json([
            'creator_id' => $conversation->created_by,
            'members' => $conversation->members()->orderBy('name')->get(['users.id', 'name', 'username', 'role', 'profile_photo_path'])
                ->map(fn ($member) => $member->only(['id', 'name', 'username', 'role', 'avatar'])),
        ]);
    }

    public function updateMembers(Request $request, ChatConversation $conversation)
    {
        $user = $this->actor($request);
        $this->authorizeGroupManager($user, $conversation);
        $data = $request->validate([
            'member_ids' => ['required', 'array', 'min:1', 'max:49'],
            'member_ids.*' => ['required', 'integer', 'distinct', 'exists:users,id'],
        ]);
        $requested = collect($data['member_ids'])->map(fn ($id) => (int) $id)->reject(fn ($id) => $id === $user->id)->unique()->values();
        abort_if($requested->isEmpty(), 422, 'Keep at least one other member in the group.');

        $current = $conversation->members()->pluck('users.id');
        $additions = $requested->diff($current);
        if ($additions->isNotEmpty()) {
            $allowed = $this->chat->people($user)->whereIn('users.id', $additions)->pluck('users.id');
            abort_unless($allowed->count() === $additions->count(), 403);
        }

        DB::transaction(function () use ($conversation, $requested, $user) {
            $locked = ChatConversation::whereKey($conversation->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->type === 'group' && $locked->created_by === $user->id, 403);
            $locked->members()->sync($requested->push($user->id)->unique()->all());
            DB::table('chat_reads')->where('conversation_id', $locked->id)->whereNotIn('user_id', $requested)->where('user_id', '!=', $user->id)->delete();
        });

        $conversation->refresh()->loadCount('members');

        return response()->json($this->chat->room($conversation, $user));
    }

    public function messages(Request $request, ChatConversation $conversation)
    {
        $user = $this->actor($request);
        $this->authorizeRoom($user, $conversation);
        $data = $request->validate(['before' => ['nullable', 'integer', 'min:1'], 'after' => ['nullable', 'integer', 'min:0']]);
        $query = $conversation->messages()->with(['sender:id,name,profile_photo_path', 'attachments']);
        $after = array_key_exists('after', $data) && $data['after'] !== null;
        if ($after) {
            $query->where('id', '>', $data['after'])->orderBy('id');
        } else {
            $query->when($data['before'] ?? null, fn ($q, $before) => $q->where('id', '<', $before))->orderByDesc('id');
        }
        $rows = $query->limit(51)->get();
        $hasMore = $rows->count() > 50;
        $rows = $rows->take(50)->sortBy('id')->values();

        return response()->json(['messages' => $rows->map(fn ($message) => $this->message($message)), 'has_more' => $hasMore, 'room' => $this->chat->room($conversation, $user)]);
    }

    private function message(ChatMessage $message): array
    {
        $message->loadMissing('attachments');

        return [
            'id' => $message->id,
            'sender_id' => $message->sender_id,
            'sender_name' => $message->sender?->name ?? $message->sender_name,
            'avatar' => $message->sender?->avatar ?? '',
            'body' => $message->body,
            'created_at' => $message->created_at,
            'attachments' => $message->attachments->map(fn (ChatMessageAttachment $attachment) => [
                'id' => $attachment->id,
                'type' => $attachment->type,
                'name' => $attachment->original_name,
                'mime_type' => $attachment->mime_type,
                'size_bytes' => $attachment->size_bytes,
                'url' => route('divertext.attachments.show', [$message->conversation_id, $attachment->id]),
            ])->values(),
        ];
    }

    public function send(Request $request, ChatConversation $conversation)
    {
        $user = $this->actor($request);
        $this->authorizeRoom($user, $conversation);
        $data = $request->validate([
            'request_id' => ['required', 'uuid'],
            'body' => ['nullable', 'string', 'max:4000'],
            'photos' => ['nullable', 'array', 'max:5'],
            'photos.*' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,gif', 'max:5120'],
            'audio' => ['nullable', 'file', 'mimetypes:audio/webm,audio/ogg,audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,video/webm', 'max:15360'],
            'files' => ['nullable', 'array', 'max:5'],
            'files.*' => ['required', 'file', 'mimes:pdf,doc,docx,xls,xlsx,csv,ppt,pptx,txt,rtf,zip,mp3,wav,m4a,ogg,webm,mp4,mov', 'max:25600'],
        ]);
        $body = trim((string) ($data['body'] ?? ''));
        $photos = array_values(array_filter($request->file('photos', [])));
        $audio = $request->file('audio');
        $files = array_values(array_filter($request->file('files', [])));
        if ($body === '' && $photos === [] && ! $audio && $files === []) {
            throw ValidationException::withMessages(['body' => 'Write a message or attach a photo, recording, or file.']);
        }
        abort_unless($this->chat->room($conversation, $user)['can_send'], 422, 'This employee is no longer active.');
        $stored = [];
        try {
            $message = DB::transaction(function () use ($user, $conversation, $data, $body, $photos, $audio, $files, &$stored) {
                ChatConversation::whereKey($conversation->id)->lockForUpdate()->firstOrFail();
                $existing = ChatMessage::where('request_id', $data['request_id'])->first();
                if ($existing) {
                    abort_unless($existing->sender_id === $user->id && $existing->conversation_id === $conversation->id, 403);

                    return $existing;
                }

                $message = ChatMessage::create([
                    'request_id' => $data['request_id'],
                    'body' => $body,
                    'conversation_id' => $conversation->id,
                    'sender_id' => $user->id,
                    'sender_name' => $user->name,
                ]);
                foreach ($photos as $photo) {
                    $this->storeAttachment($message, $photo, 'image', $user, $stored);
                }
                if ($audio) {
                    $this->storeAttachment($message, $audio, 'audio', $user, $stored);
                }
                foreach ($files as $file) {
                    $extension = strtolower($file->getClientOriginalExtension());
                    $type = in_array($extension, ['mp3', 'wav', 'm4a', 'ogg'], true)
                        ? 'audio'
                        : 'file';
                    $this->storeAttachment($message, $file, $type, $user, $stored);
                }

                return $message;
            });
        } catch (\Throwable $exception) {
            foreach ($stored as $file) {
                Storage::disk($file['disk'])->delete($file['path']);
            }

            throw $exception;
        }

        return response()->json($this->message($message->load(['sender:id,name,profile_photo_path', 'attachments'])));
    }

    private function storeAttachment(ChatMessage $message, UploadedFile $file, string $type, User $user, array &$stored): void
    {
        $field = match ($type) {
            'image' => 'photos',
            'audio' => 'audio',
            default => 'files',
        };
        app(FileMalwareScanner::class)->scanUpload($file, 'divertext_'.$type, $user, $field);
        $extension = strtolower($file->getClientOriginalExtension() ?: $file->extension() ?: match ($type) {
            'image' => 'jpg',
            'audio' => 'webm',
            default => 'bin',
        });
        $path = $file->storeAs('divertext/'.$message->conversation_id, Str::uuid().'.'.$extension, 'local');
        if (! $path) {
            throw new \RuntimeException('The DiverText attachment could not be saved.');
        }
        $stored[] = ['disk' => 'local', 'path' => $path];
        $message->attachments()->create([
            'type' => $type,
            'disk' => 'local',
            'path' => $path,
            'original_name' => mb_substr(basename(str_replace('\\', '/', $file->getClientOriginalName())), 0, 255),
            'mime_type' => $file->getMimeType() ?: $file->getClientMimeType() ?: 'application/octet-stream',
            'size_bytes' => $file->getSize() ?: 0,
        ]);
    }

    public function attachment(Request $request, ChatConversation $conversation, ChatMessageAttachment $attachment)
    {
        $user = $this->actor($request);
        $this->authorizeRoom($user, $conversation);
        abort_unless($attachment->message()->where('conversation_id', $conversation->id)->exists(), 404);
        abort_unless(Storage::disk($attachment->disk)->exists($attachment->path), 404);
        app(FileMalwareScanner::class)->assertStoredFileSafe($attachment->disk, $attachment->path, 'divertext_'.$attachment->type, $user, $attachment);

        return response()->file(Storage::disk($attachment->disk)->path($attachment->path), [
            'Content-Type' => $attachment->mime_type,
            'Content-Disposition' => "inline; filename*=UTF-8''".rawurlencode($attachment->original_name),
            'Cache-Control' => 'private, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function read(Request $request, ChatConversation $conversation)
    {
        $user = $this->actor($request);
        $this->authorizeRoom($user, $conversation);
        $data = $request->validate(['message_id' => ['required', 'integer']]);
        abort_unless($conversation->messages()->whereKey($data['message_id'])->exists(), 422);
        DB::transaction(function () use ($user, $conversation, $data) {
            User::whereKey($user->id)->lockForUpdate()->firstOrFail();
            $query = DB::table('chat_reads')->where('conversation_id', $conversation->id)->where('user_id', $user->id);
            $existing = $query->first();
            if ($existing) {
                $query->update(['last_read_message_id' => max($existing->last_read_message_id, $data['message_id']), 'updated_at' => now()]);
            } else {
                DB::table('chat_reads')->insert(['conversation_id' => $conversation->id, 'user_id' => $user->id, 'last_read_message_id' => $data['message_id'], 'created_at' => now(), 'updated_at' => now()]);
            }
        });

        return response()->json(['ok' => true]);
    }
}
