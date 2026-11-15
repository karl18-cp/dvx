import { Head, useForm } from '@inertiajs/react';
import {
    Award,
    CalendarCheck,
    Crown,
    GraduationCap,
    HeartHandshake,
    Medal,
    Plus,
    Sparkles,
    Star,
    Trophy,
    X,
} from 'lucide-react';
import { FormEvent, ReactNode, useMemo, useState } from 'react';
import EmployeeAvatar from '@/components/employee-avatar';

type Person = {
    id: number;
    name: string;
    username: string | null;
    role: string;
    avatar: string;
};

type Campaign = { id: number; name: string; abbreviation: string };

type Recognition = {
    id: number;
    recipient_id: number;
    category: string;
    title: string;
    description: string;
    icon: string;
    color: string;
    reward_points: number;
    awarded_at: string;
    recipient: Person;
    awarder: { id: number; name: string } | null;
    campaign: Campaign | null;
};

type Leader = {
    recipient: Person;
    total_points: number;
    award_count: number;
};

type Props = {
    awards: Recognition[];
    myAwards: Recognition[];
    leaderboard: Leader[];
    recipients: Person[];
    campaigns: Campaign[];
    canManage: boolean;
    summary: {
        my_awards: number;
        my_points: number;
        company_awards: number;
        this_month: number;
    };
};

const categories: Record<
    string,
    { label: string; icon: typeof Award; className: string }
> = {
    badge: { label: 'Badge', icon: Award, className: 'bg-red-50 text-red-700' },
    achievement: {
        label: 'Achievement',
        icon: Trophy,
        className: 'bg-amber-50 text-amber-700',
    },
    commendation: {
        label: 'Commendation',
        icon: HeartHandshake,
        className: 'bg-rose-50 text-rose-700',
    },
    attendance: {
        label: 'Attendance award',
        icon: CalendarCheck,
        className: 'bg-emerald-50 text-emerald-700',
    },
    learning: {
        label: 'Learning milestone',
        icon: GraduationCap,
        className: 'bg-violet-50 text-violet-700',
    },
    campaign_recognition: {
        label: 'Campaign recognition',
        icon: Sparkles,
        className: 'bg-blue-50 text-blue-700',
    },
};

const inputStyles =
    'min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-100';

export default function Recognition({
    awards,
    myAwards,
    leaderboard,
    recipients,
    campaigns,
    canManage,
    summary,
}: Props) {
    const [tab, setTab] = useState<'feed' | 'mine' | 'leaders'>('feed');
    const [filter, setFilter] = useState('all');
    const [showAward, setShowAward] = useState(false);
    const visibleAwards = useMemo(
        () =>
            (tab === 'mine' ? myAwards : awards).filter(
                (award) => filter === 'all' || award.category === filter,
            ),
        [awards, filter, myAwards, tab],
    );

    return (
        <>
            <Head title="Recognition & Rewards" />
            <main className="min-h-full bg-[radial-gradient(circle_at_top_left,#fff1f2_0,transparent_35%),linear-gradient(135deg,#fff_0%,#fff8f8_52%,#f8fafc_100%)] px-5 py-8 lg:px-10">
                <section className="mx-auto max-w-[1500px]">
                    <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                        <div>
                            <p className="text-xs font-bold tracking-[0.24em] text-red-700 uppercase">
                                Celebrate great work
                            </p>
                            <h1 className="mt-2 flex items-center gap-3 text-3xl font-black text-slate-950 lg:text-4xl">
                                <Award className="text-red-700" size={36} />
                                Recognition & Rewards
                            </h1>
                            <p className="mt-2 max-w-2xl text-slate-600">
                                Badges, achievements, commendations, attendance
                                awards, learning milestones, and campaign wins.
                            </p>
                        </div>
                        {canManage && (
                            <button
                                type="button"
                                onClick={() => setShowAward(true)}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 px-5 font-bold text-white shadow-lg shadow-red-200 transition hover:bg-red-800"
                            >
                                <Plus size={19} /> Give recognition
                            </button>
                        )}
                    </header>

                    <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <SummaryCard
                            icon={Medal}
                            label="My awards"
                            value={summary.my_awards}
                        />
                        <SummaryCard
                            icon={Star}
                            label="My reward points"
                            value={summary.my_points}
                        />
                        <SummaryCard
                            icon={Award}
                            label="Company recognitions"
                            value={summary.company_awards}
                        />
                        <SummaryCard
                            icon={Sparkles}
                            label="Awarded this month"
                            value={summary.this_month}
                        />
                    </div>

                    <div className="mt-7 overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-col gap-4 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between lg:px-6">
                            <div className="flex gap-1 rounded-2xl bg-slate-100 p-1">
                                {(
                                    [
                                        ['feed', 'Recognition feed'],
                                        ['mine', 'My achievements'],
                                        ['leaders', 'Leaderboard'],
                                    ] as const
                                ).map(([value, label]) => (
                                    <button
                                        key={value}
                                        type="button"
                                        onClick={() => setTab(value)}
                                        className={`rounded-xl px-4 py-2 text-sm font-bold transition ${tab === value ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600 hover:text-slate-950'}`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>
                            {tab !== 'leaders' && (
                                <select
                                    value={filter}
                                    onChange={(event) =>
                                        setFilter(event.target.value)
                                    }
                                    className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none focus:border-red-400 focus:ring-4 focus:ring-red-100"
                                >
                                    <option value="all">
                                        All recognition types
                                    </option>
                                    {Object.entries(categories).map(
                                        ([value, item]) => (
                                            <option key={value} value={value}>
                                                {item.label}
                                            </option>
                                        ),
                                    )}
                                </select>
                            )}
                        </div>

                        {tab === 'leaders' ? (
                            <Leaderboard leaders={leaderboard} />
                        ) : visibleAwards.length ? (
                            <div className="grid gap-4 p-5 md:grid-cols-2 lg:p-6 xl:grid-cols-3">
                                {visibleAwards.map((award) => (
                                    <AwardCard key={award.id} award={award} />
                                ))}
                            </div>
                        ) : (
                            <div className="flex min-h-80 flex-col items-center justify-center px-5 text-center">
                                <Award size={48} className="text-red-200" />
                                <h2 className="mt-4 text-xl font-black text-slate-900">
                                    Recognition starts here
                                </h2>
                                <p className="mt-2 max-w-md text-slate-500">
                                    Awards appear as milestones are reached or
                                    leaders recognize excellent work.
                                </p>
                            </div>
                        )}
                    </div>
                </section>
            </main>
            {showAward && (
                <AwardModal
                    recipients={recipients}
                    campaigns={campaigns}
                    onClose={() => setShowAward(false)}
                />
            )}
        </>
    );
}

function SummaryCard({
    icon: Icon,
    label,
    value,
}: {
    icon: typeof Award;
    label: string;
    value: number;
}) {
    return (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-red-700">
                    <Icon size={23} />
                </span>
                <div>
                    <p className="text-sm font-semibold text-slate-500">
                        {label}
                    </p>
                    <p className="text-2xl font-black text-slate-950">
                        {value.toLocaleString()}
                    </p>
                </div>
            </div>
        </div>
    );
}

function AwardCard({ award }: { award: Recognition }) {
    const category = categories[award.category] ?? categories.badge;
    const Icon = category.icon;
    return (
        <article className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="absolute top-0 right-0 size-24 translate-x-8 -translate-y-8 rounded-full bg-red-50" />
            <div className="relative flex items-start justify-between gap-3">
                <span
                    className={`grid size-12 shrink-0 place-items-center rounded-2xl ${category.className}`}
                >
                    <Icon size={24} />
                </span>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-black text-amber-700">
                    +{award.reward_points} pts
                </span>
            </div>
            <div className="relative mt-5 flex items-center gap-3">
                <EmployeeAvatar
                    name={award.recipient.name}
                    avatar={award.recipient.avatar}
                    className="size-11"
                />
                <div className="min-w-0">
                    <p className="truncate font-black text-slate-950">
                        {award.recipient.name}
                    </p>
                    <p className="text-xs font-semibold text-slate-500">
                        {category.label}
                    </p>
                </div>
            </div>
            <h3 className="mt-5 text-lg font-black text-slate-950">
                {award.title}
            </h3>
            <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-600">
                {award.description}
            </p>
            {award.campaign && (
                <p className="mt-4 inline-flex rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                    {award.campaign.name}
                </p>
            )}
            <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                {award.awarder ? `Recognized by ${award.awarder.name} · ` : ''}
                {new Intl.DateTimeFormat('en-PH', {
                    dateStyle: 'medium',
                }).format(new Date(award.awarded_at))}
            </p>
        </article>
    );
}

function Leaderboard({ leaders }: { leaders: Leader[] }) {
    return leaders.length ? (
        <div className="divide-y divide-slate-100 p-4 lg:p-6">
            {leaders.map((leader, index) => (
                <div
                    key={leader.recipient.id}
                    className="flex items-center gap-4 px-3 py-4"
                >
                    <span
                        className={`grid size-9 place-items-center rounded-xl font-black ${index < 3 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'}`}
                    >
                        {index + 1}
                    </span>
                    <EmployeeAvatar
                        name={leader.recipient.name}
                        avatar={leader.recipient.avatar}
                        className="size-12"
                    />
                    <div className="min-w-0 flex-1">
                        <p className="truncate font-black text-slate-950">
                            {leader.recipient.name}
                        </p>
                        <p className="text-sm text-slate-500">
                            {leader.award_count} recognition
                            {leader.award_count === 1 ? '' : 's'}
                        </p>
                    </div>
                    <div className="text-right">
                        <p className="text-xl font-black text-red-700">
                            {leader.total_points}
                        </p>
                        <p className="text-xs font-bold text-slate-500">
                            reward points
                        </p>
                    </div>
                    {index === 0 && (
                        <Crown className="hidden text-amber-500 sm:block" />
                    )}
                </div>
            ))}
        </div>
    ) : (
        <div className="grid min-h-80 place-items-center text-slate-500">
            The rewards leaderboard starts with the first award.
        </div>
    );
}

function AwardModal({
    recipients,
    campaigns,
    onClose,
}: {
    recipients: Person[];
    campaigns: Campaign[];
    onClose: () => void;
}) {
    const form = useForm({
        request_key: crypto.randomUUID(),
        recipient_id: '',
        category: 'commendation',
        campaign_id: '',
        title: '',
        description: '',
        reward_points: 10,
    });
    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.post('/recognition', { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4 backdrop-blur-sm"
            onMouseDown={(event) =>
                event.target === event.currentTarget && onClose()
            }
        >
            <form
                onSubmit={submit}
                className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-[30px] bg-white shadow-2xl"
            >
                <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-5 backdrop-blur">
                    <div>
                        <h2 className="text-2xl font-black text-slate-950">
                            Give recognition
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Celebrate a meaningful contribution.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="grid size-10 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                        aria-label="Close"
                    >
                        <X />
                    </button>
                </header>
                <div className="grid gap-5 p-6 sm:grid-cols-2">
                    <Field label="Recipient" error={form.errors.recipient_id}>
                        <select
                            value={form.data.recipient_id}
                            onChange={(e) =>
                                form.setData('recipient_id', e.target.value)
                            }
                            required
                            className={inputStyles}
                        >
                            <option value="">Select employee</option>
                            {recipients.map((person) => (
                                <option key={person.id} value={person.id}>
                                    {person.name} · {person.username}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field
                        label="Recognition type"
                        error={form.errors.category}
                    >
                        <select
                            value={form.data.category}
                            onChange={(e) =>
                                form.setData('category', e.target.value)
                            }
                            className={inputStyles}
                        >
                            <option value="commendation">Commendation</option>
                            <option value="badge">Badge</option>
                            <option value="campaign_recognition">
                                Campaign recognition
                            </option>
                        </select>
                    </Field>
                    {form.data.category === 'campaign_recognition' && (
                        <Field label="Campaign" error={form.errors.campaign_id}>
                            <select
                                value={form.data.campaign_id}
                                onChange={(e) =>
                                    form.setData('campaign_id', e.target.value)
                                }
                                required
                                className={inputStyles}
                            >
                                <option value="">Select campaign</option>
                                {campaigns.map((campaign) => (
                                    <option
                                        key={campaign.id}
                                        value={campaign.id}
                                    >
                                        {campaign.name}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    <Field
                        label="Reward points"
                        error={form.errors.reward_points}
                    >
                        <input
                            type="number"
                            min={0}
                            max={500}
                            value={form.data.reward_points}
                            onChange={(e) =>
                                form.setData(
                                    'reward_points',
                                    Number(e.target.value),
                                )
                            }
                            className={inputStyles}
                        />
                    </Field>
                    <div className="sm:col-span-2">
                        <Field
                            label="Recognition title"
                            error={form.errors.title}
                        >
                            <input
                                value={form.data.title}
                                onChange={(e) =>
                                    form.setData('title', e.target.value)
                                }
                                maxLength={150}
                                required
                                placeholder="Example: Customer Experience Champion"
                                className={inputStyles}
                            />
                        </Field>
                    </div>
                    <div className="sm:col-span-2">
                        <Field label="Message" error={form.errors.description}>
                            <textarea
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                                maxLength={2000}
                                required
                                rows={5}
                                placeholder="Describe the contribution and why it deserves recognition."
                                className={`${inputStyles} resize-none`}
                            />
                        </Field>
                    </div>
                </div>
                <footer className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-xl px-5 py-3 font-bold text-slate-600 hover:bg-slate-100"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white hover:bg-red-800 disabled:opacity-50"
                    >
                        {form.processing ? 'Awarding…' : 'Give recognition'}
                    </button>
                </footer>
            </form>
        </div>
    );
}

function Field({
    label,
    error,
    children,
}: {
    label: string;
    error?: string;
    children: ReactNode;
}) {
    return (
        <label className="block">
            <span className="mb-2 block text-sm font-bold text-slate-800">
                {label}
            </span>
            {children}
            {error && (
                <span className="mt-1 block text-xs font-semibold text-red-600">
                    {error}
                </span>
            )}
        </label>
    );
}

Recognition.layout = {
    breadcrumbs: [{ title: 'Recognition & Rewards', href: '/recognition' }],
};
