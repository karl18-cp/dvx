<?php

namespace App\Services;

use App\Models\SensitiveDataAccessLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

class SensitiveDataAccessService
{
    private const ALLOWED_METADATA = ['section', 'document_version', 'signed', 'inline', 'application_reference', 'result', 'scope'];

    public function record(User $actor, string $dataType, string $action, Model|string|null $target = null, ?User $subject = null, ?string $context = null, array $metadata = []): SensitiveDataAccessLog
    {
        $request = request();
        $httpRequest = ! app()->runningInConsole() || $request->route() !== null;
        $targetType = $target instanceof Model ? $target::class : $target;
        $targetId = $target instanceof Model ? (int) $target->getKey() : null;

        return SensitiveDataAccessLog::query()->create([
            'actor_id' => $actor->id,
            'subject_user_id' => $subject?->id,
            'data_type' => $dataType,
            'action' => $action,
            'target_type' => $targetType,
            'target_id' => $targetId,
            'context' => $context ? mb_substr($context, 0, 255) : null,
            'route_name' => $httpRequest ? $request->route()?->getName() : null,
            'ip_address' => $httpRequest ? $request->ip() : null,
            'user_agent' => $httpRequest ? mb_substr((string) $request->userAgent(), 0, 500) : null,
            'metadata' => collect($metadata)->only(self::ALLOWED_METADATA)->all(),
            'accessed_at' => now(),
        ]);
    }
}
