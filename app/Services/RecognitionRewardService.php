<?php

namespace App\Services;

use App\Models\AssessmentAttempt;
use App\Models\AttendanceRecord;
use App\Models\EmployeeFormResponse;
use App\Models\RecognitionAward;
use App\Models\RecognitionDefinition;
use App\Models\User;
use Illuminate\Support\Str;

class RecognitionRewardService
{
    private const DEFINITIONS = [
        ['slug' => 'attendance-starter', 'name' => 'Reliable Start', 'category' => 'attendance', 'description' => 'Completed 5 on-time workdays.', 'icon' => 'calendar-check', 'color' => 'emerald', 'reward_points' => 10, 'criteria' => ['metric' => 'on_time_shifts', 'threshold' => 5]],
        ['slug' => 'attendance-star', 'name' => 'Attendance Star', 'category' => 'attendance', 'description' => 'Completed 20 on-time workdays.', 'icon' => 'calendar-check', 'color' => 'blue', 'reward_points' => 30, 'criteria' => ['metric' => 'on_time_shifts', 'threshold' => 20]],
        ['slug' => 'attendance-champion', 'name' => 'Attendance Champion', 'category' => 'attendance', 'description' => 'Completed 60 on-time workdays.', 'icon' => 'calendar-check', 'color' => 'amber', 'reward_points' => 75, 'criteria' => ['metric' => 'on_time_shifts', 'threshold' => 60]],
        ['slug' => 'first-learning-win', 'name' => 'First Learning Win', 'category' => 'learning', 'description' => 'Passed a first learning assessment.', 'icon' => 'graduation-cap', 'color' => 'violet', 'reward_points' => 10, 'criteria' => ['metric' => 'passed_assessments', 'threshold' => 1]],
        ['slug' => 'learning-explorer', 'name' => 'Learning Explorer', 'category' => 'learning', 'description' => 'Passed 5 learning assessments.', 'icon' => 'graduation-cap', 'color' => 'indigo', 'reward_points' => 30, 'criteria' => ['metric' => 'passed_assessments', 'threshold' => 5]],
        ['slug' => 'learning-champion', 'name' => 'Learning Champion', 'category' => 'learning', 'description' => 'Passed 10 learning assessments.', 'icon' => 'graduation-cap', 'color' => 'amber', 'reward_points' => 60, 'criteria' => ['metric' => 'passed_assessments', 'threshold' => 10]],
        ['slug' => 'perfect-assessment', 'name' => 'Perfect Score', 'category' => 'achievement', 'description' => 'Earned 100% on a learning assessment.', 'icon' => 'trophy', 'color' => 'amber', 'reward_points' => 40, 'criteria' => ['metric' => 'perfect_assessment', 'threshold' => 1]],
        ['slug' => 'rising-performer', 'name' => 'Rising Performer', 'category' => 'achievement', 'description' => 'Earned 10 ranking points.', 'icon' => 'trending-up', 'color' => 'rose', 'reward_points' => 10, 'criteria' => ['metric' => 'ranking_points', 'threshold' => 10]],
        ['slug' => 'performance-pro', 'name' => 'Performance Pro', 'category' => 'achievement', 'description' => 'Earned 50 ranking points.', 'icon' => 'trophy', 'color' => 'red', 'reward_points' => 40, 'criteria' => ['metric' => 'ranking_points', 'threshold' => 50]],
        ['slug' => 'ranking-elite', 'name' => 'Ranking Elite', 'category' => 'achievement', 'description' => 'Earned 100 ranking points.', 'icon' => 'crown', 'color' => 'amber', 'reward_points' => 100, 'criteria' => ['metric' => 'ranking_points', 'threshold' => 100]],
    ];

    public function __construct(private AssessmentNotificationService $notifications) {}

    public function ensureDefinitions(): void
    {
        foreach (self::DEFINITIONS as $definition) {
            RecognitionDefinition::query()->updateOrCreate(
                ['slug' => $definition['slug']],
                [...$definition, 'is_automatic' => true, 'is_active' => true],
            );
        }
    }

    public function sync(User $user): int
    {
        $this->ensureDefinitions();

        $metrics = [
            'on_time_shifts' => AttendanceRecord::query()
                ->where('user_id', $user->id)
                ->whereNotNull('time_in')->whereNotNull('time_out')
                ->whereNotIn('status', ['late', 'absent', 'leave'])
                ->count(),
            'passed_assessments' => AssessmentAttempt::query()
                ->where('employee_id', $user->id)->where('passed', true)->count(),
            'perfect_assessment' => AssessmentAttempt::query()
                ->where('employee_id', $user->id)->where('passed', true)->where('percentage', '>=', 100)->exists() ? 1 : 0,
            'ranking_points' => (int) EmployeeFormResponse::query()
                ->where('employee_id', $user->id)->where('ranking_enabled', true)->sum('points'),
        ];

        $created = 0;
        foreach (RecognitionDefinition::query()->where('is_automatic', true)->where('is_active', true)->get() as $definition) {
            $criteria = $definition->criteria ?? [];
            $metric = $criteria['metric'] ?? null;
            if (! $metric || ($metrics[$metric] ?? 0) < (int) ($criteria['threshold'] ?? PHP_INT_MAX)) {
                continue;
            }

            $award = RecognitionAward::query()->firstOrCreate(
                ['recipient_id' => $user->id, 'source_key' => 'automatic:'.$definition->slug],
                [
                    'request_key' => (string) Str::uuid(),
                    'recognition_definition_id' => $definition->id,
                    'category' => $definition->category,
                    'title' => $definition->name,
                    'description' => $definition->description,
                    'icon' => $definition->icon,
                    'color' => $definition->color,
                    'reward_points' => $definition->reward_points,
                    'awarded_at' => now(),
                ],
            );

            if ($award->wasRecentlyCreated) {
                $created++;
                $this->notifications->createForUser(
                    $user,
                    'recognition:'.$award->id,
                    'recognition',
                    'Recognition earned: '.$award->title,
                    $award->description.' You earned '.$award->reward_points.' reward points.',
                    '/recognition',
                );
            }
        }

        return $created;
    }

    public function syncAll(): int
    {
        $created = 0;
        User::query()->where('status', 'active')->orderBy('id')->chunkById(100, function ($users) use (&$created) {
            foreach ($users as $user) {
                if ($user->canAccessAccount()) {
                    $created += $this->sync($user);
                }
            }
        });

        return $created;
    }
}
