<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class NotificationPreferenceController extends Controller
{
    public function edit(Request $request): Response
    {
        $preference = $request->user()->notificationPreference()->firstOrNew();

        return Inertia::render('settings/notifications', [
            'preference' => [
                'email_delivery' => $preference->email_delivery,
                'quiet_hours_enabled' => $preference->quiet_hours_enabled,
                'quiet_start' => substr($preference->quiet_start, 0, 5),
                'quiet_end' => substr($preference->quiet_end, 0, 5),
                'timezone' => $preference->timezone,
            ],
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'email_delivery' => ['required', Rule::in(['immediate', 'daily_digest', 'weekly_digest', 'in_system_only'])],
            'quiet_hours_enabled' => ['required', 'boolean'],
            'quiet_start' => ['required', 'date_format:H:i'],
            'quiet_end' => ['required', 'date_format:H:i', 'different:quiet_start'],
        ]);

        $request->user()->notificationPreference()->updateOrCreate([], [...$data, 'timezone' => 'Asia/Manila']);

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Notification preferences updated.']);

        return back();
    }
}
