<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Collection;

class HelpDeskRecipientService
{
    public function forCategory(string $category): Collection
    {
        return User::query()->where('status', 'active')->whereIn('role', match ($category) {
            'payroll' => ['admin', 'accounting'],
            'it', 'account_access' => ['admin', 'it_admin', 'it_support', 'it_developer'],
            'hr', 'facility' => ['admin', 'manager'],
            default => ['admin'],
        })->get()->filter(fn (User $user) => $user->hasPermission('help_desk.manage'))->values();
    }
}
