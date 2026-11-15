import { Head, useForm } from '@inertiajs/react';
import { Bell, Clock3, Mail, ShieldCheck } from 'lucide-react';
import type { FormEvent } from 'react';
import Heading from '@/components/heading';

type Preference = {
    email_delivery:
        'immediate' | 'daily_digest' | 'weekly_digest' | 'in_system_only';
    quiet_hours_enabled: boolean;
    quiet_start: string;
    quiet_end: string;
    timezone: string;
};

const choices = [
    {
        value: 'immediate',
        title: 'Immediate email',
        description: 'Email each optional update as soon as it is available.',
    },
    {
        value: 'daily_digest',
        title: 'Daily digest',
        description:
            'Combine optional updates into one email each day at 6:00 PM.',
    },
    {
        value: 'weekly_digest',
        title: 'Weekly digest',
        description:
            'Combine optional updates into one email every Monday at 9:00 AM.',
    },
    {
        value: 'in_system_only',
        title: 'In-system only',
        description:
            'Keep optional updates in the notification bell without email.',
    },
] as const;

export default function NotificationPreferences({
    preference,
}: {
    preference: Preference;
}) {
    const form = useForm({
        email_delivery: preference.email_delivery,
        quiet_hours_enabled: preference.quiet_hours_enabled,
        quiet_start: preference.quiet_start,
        quiet_end: preference.quiet_end,
    });

    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.put('/settings/notifications', { preserveScroll: true });
    };

    return (
        <>
            <Head title="Notification preferences" />
            <h1 className="sr-only">Notification preferences</h1>

            <form onSubmit={submit} className="space-y-7">
                <Heading
                    variant="small"
                    title="Notification preferences"
                    description="Choose how optional workplace updates reach you."
                />

                <div className="space-y-3">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                        <Mail className="size-5 text-red-700" /> Email delivery
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                        {choices.map((choice) => (
                            <label
                                key={choice.value}
                                className={`cursor-pointer rounded-2xl border p-4 transition ${form.data.email_delivery === choice.value ? 'border-red-500 bg-red-50 ring-2 ring-red-100' : 'border-slate-200 hover:border-slate-300'}`}
                            >
                                <div className="flex gap-3">
                                    <input
                                        type="radio"
                                        name="email_delivery"
                                        value={choice.value}
                                        checked={
                                            form.data.email_delivery ===
                                            choice.value
                                        }
                                        onChange={() =>
                                            form.setData(
                                                'email_delivery',
                                                choice.value,
                                            )
                                        }
                                        className="mt-1 size-4 accent-red-700"
                                    />
                                    <div>
                                        <p className="font-bold text-slate-900">
                                            {choice.title}
                                        </p>
                                        <p className="mt-1 text-sm leading-5 text-slate-500">
                                            {choice.description}
                                        </p>
                                    </div>
                                </div>
                            </label>
                        ))}
                    </div>
                    {form.errors.email_delivery && (
                        <p className="text-sm font-semibold text-red-600">
                            {form.errors.email_delivery}
                        </p>
                    )}
                </div>

                <div className="rounded-2xl border border-slate-200 p-5">
                    <label className="flex cursor-pointer items-start justify-between gap-4">
                        <div className="flex gap-3">
                            <Clock3 className="mt-0.5 size-5 text-red-700" />
                            <div>
                                <p className="font-bold text-slate-900">
                                    Quiet hours
                                </p>
                                <p className="mt-1 text-sm text-slate-500">
                                    Delay optional immediate emails during your
                                    off-hours. Times use {preference.timezone}.
                                </p>
                            </div>
                        </div>
                        <input
                            type="checkbox"
                            checked={form.data.quiet_hours_enabled}
                            onChange={(event) =>
                                form.setData(
                                    'quiet_hours_enabled',
                                    event.target.checked,
                                )
                            }
                            className="mt-1 size-5 accent-red-700"
                        />
                    </label>

                    {form.data.quiet_hours_enabled && (
                        <div className="mt-5 grid gap-4 sm:grid-cols-2">
                            <label className="space-y-1.5">
                                <span className="text-sm font-bold text-slate-700">
                                    Starts
                                </span>
                                <input
                                    type="time"
                                    value={form.data.quiet_start}
                                    onChange={(event) =>
                                        form.setData(
                                            'quiet_start',
                                            event.target.value,
                                        )
                                    }
                                    className="h-12 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                                />
                                {form.errors.quiet_start && (
                                    <span className="text-xs font-semibold text-red-600">
                                        {form.errors.quiet_start}
                                    </span>
                                )}
                            </label>
                            <label className="space-y-1.5">
                                <span className="text-sm font-bold text-slate-700">
                                    Ends
                                </span>
                                <input
                                    type="time"
                                    value={form.data.quiet_end}
                                    onChange={(event) =>
                                        form.setData(
                                            'quiet_end',
                                            event.target.value,
                                        )
                                    }
                                    className="h-12 w-full rounded-xl border border-slate-300 px-3 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                                />
                                {form.errors.quiet_end && (
                                    <span className="text-xs font-semibold text-red-600">
                                        {form.errors.quiet_end}
                                    </span>
                                )}
                            </label>
                        </div>
                    )}
                </div>

                <div className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    <ShieldCheck className="mt-0.5 size-5 shrink-0" />
                    <div>
                        <p className="font-bold">Mandatory notices stay on.</p>
                        <p className="mt-1 leading-5">
                            Sanctions, payroll and payment notices are always
                            delivered immediately and are not delayed by quiet
                            hours. All updates continue to appear in your
                            in-system notification feed.
                        </p>
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={form.processing || !form.isDirty}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-red-700 px-5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                    <Bell className="size-4" />
                    {form.processing ? 'Saving…' : 'Save preferences'}
                </button>
            </form>
        </>
    );
}

NotificationPreferences.layout = {
    breadcrumbs: [
        {
            title: 'Notification preferences',
            href: '/settings/notifications',
        },
    ],
};
