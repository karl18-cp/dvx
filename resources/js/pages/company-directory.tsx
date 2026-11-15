import { Head } from '@inertiajs/react';
import {
    Building2,
    Mail,
    Network,
    Phone,
    Search,
    ShieldCheck,
    UserRoundCheck,
    UsersRound,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import EmployeeAvatar from '@/components/employee-avatar';

type SmallPerson = {
    id: number;
    name: string;
    username: string | null;
    role: string;
    avatar: string;
};

type Person = SmallPerson & {
    role_label: string;
    email: string | null;
    phone: string | null;
    teams: { id: number; name: string }[];
    campaigns: { id: number; name: string; abbreviation: string }[];
    reports_to: SmallPerson[];
};

type Team = {
    id: number;
    name: string;
    leader_ids: number[];
    member_ids: number[];
};

type Campaign = {
    id: number;
    name: string;
    abbreviation: string;
    teams: Team[];
};

type Props = {
    people: Person[];
    campaigns: Campaign[];
    leadershipIds: number[];
    canViewContacts: boolean;
    summary: {
        people: number;
        campaigns: number;
        teams: number;
        leaders: number;
    };
};

const roleOrder = [
    'admin',
    'manager',
    'qa_admin',
    'accounting',
    'team_leader',
    'agent',
    'trainee',
    'it_admin',
    'it_support',
    'it_developer',
];

export default function CompanyDirectory({
    people,
    campaigns,
    leadershipIds,
    canViewContacts,
    summary,
}: Props) {
    const [view, setView] = useState<'directory' | 'organization'>('directory');
    const [search, setSearch] = useState('');
    const [campaign, setCampaign] = useState('');
    const [team, setTeam] = useState('');
    const [role, setRole] = useState('');
    const [selected, setSelected] = useState<Person | null>(null);

    const peopleById = useMemo(
        () => new Map(people.map((person) => [person.id, person])),
        [people],
    );
    const teams = useMemo(
        () =>
            campaigns
                .flatMap((item) => item.teams)
                .sort((a, b) => a.name.localeCompare(b.name)),
        [campaigns],
    );
    const roles = useMemo(
        () =>
            [...new Set(people.map((person) => person.role))].sort(
                (a, b) => roleOrder.indexOf(a) - roleOrder.indexOf(b),
            ),
        [people],
    );
    const filtered = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return people.filter(
            (person) =>
                (!needle ||
                    person.name.toLowerCase().includes(needle) ||
                    person.username?.toLowerCase().includes(needle) ||
                    person.role_label.toLowerCase().includes(needle) ||
                    person.teams.some((item) =>
                        item.name.toLowerCase().includes(needle),
                    ) ||
                    person.campaigns.some((item) =>
                        item.name.toLowerCase().includes(needle),
                    )) &&
                (!campaign ||
                    person.campaigns.some(
                        (item) => String(item.id) === campaign,
                    )) &&
                (!team ||
                    person.teams.some((item) => String(item.id) === team)) &&
                (!role || person.role === role),
        );
    }, [campaign, people, role, search, team]);

    const leadership = leadershipIds
        .map((id) => peopleById.get(id))
        .filter((person): person is Person => Boolean(person));
    const assignedIds = new Set(
        campaigns.flatMap((item) =>
            item.teams.flatMap((entry) => [
                ...entry.leader_ids,
                ...entry.member_ids,
            ]),
        ),
    );
    const unassigned = people.filter(
        (person) =>
            !assignedIds.has(person.id) && !leadershipIds.includes(person.id),
    );

    return (
        <>
            <Head title="Company Directory" />
            <main className="min-h-full bg-[linear-gradient(135deg,#fff7f7_0%,#f8fafc_55%,#fff_100%)] px-5 py-8 lg:px-10">
                <div className="mx-auto max-w-[1600px] space-y-6">
                    <header className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
                        <div>
                            <p className="mb-2 text-xs font-bold tracking-[0.22em] text-red-700 uppercase">
                                People and reporting structure
                            </p>
                            <h1 className="flex items-center gap-3 text-3xl font-black text-slate-950">
                                <Network className="size-8 text-red-700" />
                                Company Directory
                            </h1>
                            <p className="mt-2 max-w-3xl text-slate-600">
                                Find coworkers by campaign, team, and role or
                                explore how teams report through the
                                organization.
                            </p>
                        </div>
                        <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
                            {[
                                ['directory', UsersRound, 'Directory'],
                                ['organization', Network, 'Organization chart'],
                            ].map(([value, Icon, label]) => {
                                const TabIcon = Icon as typeof UsersRound;
                                return (
                                    <button
                                        key={String(value)}
                                        type="button"
                                        onClick={() =>
                                            setView(
                                                value as
                                                    | 'directory'
                                                    | 'organization',
                                            )
                                        }
                                        className={`inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold ${view === value ? 'bg-red-700 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                                    >
                                        <TabIcon className="size-4" />
                                        {String(label)}
                                    </button>
                                );
                            })}
                        </div>
                    </header>

                    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {[
                            ['Active people', summary.people, UsersRound],
                            ['Campaigns', summary.campaigns, Building2],
                            ['Teams', summary.teams, Network],
                            ['Team leaders', summary.leaders, UserRoundCheck],
                        ].map(([label, value, Icon]) => {
                            const CardIcon = Icon as typeof UsersRound;
                            return (
                                <article
                                    key={String(label)}
                                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                                >
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="text-sm font-semibold text-slate-500">
                                                {String(label)}
                                            </p>
                                            <p className="mt-1 text-3xl font-black text-slate-950">
                                                {Number(value)}
                                            </p>
                                        </div>
                                        <CardIcon className="size-7 text-red-700" />
                                    </div>
                                </article>
                            );
                        })}
                    </section>

                    {!canViewContacts && (
                        <div className="flex gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
                            <ShieldCheck className="mt-0.5 size-5 shrink-0" />
                            <p>
                                Contact information is private. Your role can
                                view workplace identity, assignments, and
                                reporting relationships only.
                            </p>
                        </div>
                    )}

                    {view === 'directory' ? (
                        <>
                            <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:grid-cols-[minmax(260px,1fr)_220px_220px_200px]">
                                <label className="relative">
                                    <Search className="absolute top-1/2 left-4 size-4 -translate-y-1/2 text-slate-400" />
                                    <input
                                        value={search}
                                        onChange={(event) =>
                                            setSearch(event.target.value)
                                        }
                                        className="h-12 w-full rounded-xl border border-slate-300 pr-4 pl-11 outline-none focus:border-red-500 focus:ring-2 focus:ring-red-100"
                                        placeholder="Search name, ID, campaign, or team"
                                    />
                                </label>
                                <select
                                    value={campaign}
                                    onChange={(event) => {
                                        setCampaign(event.target.value);
                                        setTeam('');
                                    }}
                                    className="h-12 rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-700"
                                >
                                    <option value="">All campaigns</option>
                                    {campaigns.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.name}
                                        </option>
                                    ))}
                                </select>
                                <select
                                    value={team}
                                    onChange={(event) =>
                                        setTeam(event.target.value)
                                    }
                                    className="h-12 rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-700"
                                >
                                    <option value="">All teams</option>
                                    {teams
                                        .filter(
                                            (item) =>
                                                !campaign ||
                                                campaigns
                                                    .find(
                                                        (entry) =>
                                                            String(entry.id) ===
                                                            campaign,
                                                    )
                                                    ?.teams.some(
                                                        (entry) =>
                                                            entry.id ===
                                                            item.id,
                                                    ),
                                        )
                                        .map((item) => (
                                            <option
                                                key={item.id}
                                                value={item.id}
                                            >
                                                {item.name}
                                            </option>
                                        ))}
                                </select>
                                <select
                                    value={role}
                                    onChange={(event) =>
                                        setRole(event.target.value)
                                    }
                                    className="h-12 rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-700"
                                >
                                    <option value="">All roles</option>
                                    {roles.map((item) => (
                                        <option key={item} value={item}>
                                            {item
                                                .replaceAll('_', ' ')
                                                .replace(/\b\w/g, (letter) =>
                                                    letter.toUpperCase(),
                                                )}
                                        </option>
                                    ))}
                                </select>
                            </section>

                            <div className="flex items-center justify-between">
                                <h2 className="font-black text-slate-900">
                                    {filtered.length} people
                                </h2>
                                {(search || campaign || team || role) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            setCampaign('');
                                            setTeam('');
                                            setRole('');
                                        }}
                                        className="text-sm font-bold text-red-700"
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>

                            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {filtered.map((person) => (
                                    <PersonCard
                                        key={person.id}
                                        person={person}
                                        onOpen={() => setSelected(person)}
                                    />
                                ))}
                            </section>
                            {!filtered.length && (
                                <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center text-slate-500">
                                    No employees match these filters.
                                </div>
                            )}
                        </>
                    ) : (
                        <OrganizationChart
                            leadership={leadership}
                            campaigns={campaigns}
                            peopleById={peopleById}
                            unassigned={unassigned}
                            onOpen={setSelected}
                        />
                    )}
                </div>
            </main>

            {selected && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
                    role="dialog"
                    aria-modal="true"
                >
                    <div className="w-full max-w-lg overflow-hidden rounded-[28px] bg-white shadow-2xl">
                        <header className="flex items-start justify-between border-b border-slate-200 p-6">
                            <div className="flex items-center gap-4">
                                <EmployeeAvatar
                                    name={selected.name}
                                    avatar={selected.avatar}
                                    className="size-16"
                                />
                                <div>
                                    <h2 className="text-xl font-black text-slate-950">
                                        {selected.name}
                                    </h2>
                                    <p className="text-sm font-semibold text-red-700">
                                        {selected.role_label}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {selected.username || 'No employee ID'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelected(null)}
                                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
                                aria-label="Close profile"
                            >
                                <X className="size-5" />
                            </button>
                        </header>
                        <div className="space-y-5 p-6">
                            <DetailList
                                label="Campaigns"
                                value={
                                    selected.campaigns
                                        .map((item) => item.name)
                                        .join(', ') || 'Not assigned'
                                }
                            />
                            <DetailList
                                label="Teams"
                                value={
                                    selected.teams
                                        .map((item) => item.name)
                                        .join(', ') || 'Not assigned'
                                }
                            />
                            <DetailList
                                label="Reports to"
                                value={
                                    selected.reports_to
                                        .map((item) => item.name)
                                        .join(', ') || 'No direct team leader'
                                }
                            />
                            {(selected.email || selected.phone) && (
                                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                                    <p className="mb-3 text-xs font-bold tracking-wider text-slate-500 uppercase">
                                        Contact details
                                    </p>
                                    {selected.email && (
                                        <p className="flex items-center gap-2 text-sm text-slate-700">
                                            <Mail className="size-4 text-red-700" />
                                            {selected.email}
                                        </p>
                                    )}
                                    {selected.phone && (
                                        <p className="mt-2 flex items-center gap-2 text-sm text-slate-700">
                                            <Phone className="size-4 text-red-700" />
                                            {selected.phone}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

function PersonCard({
    person,
    onOpen,
}: {
    person: Person;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className="rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md"
        >
            <div className="flex items-start gap-4">
                <EmployeeAvatar
                    name={person.name}
                    avatar={person.avatar}
                    className="size-14 shrink-0"
                />
                <div className="min-w-0 flex-1">
                    <h3 className="truncate font-black text-slate-950">
                        {person.name}
                    </h3>
                    <p className="text-sm font-semibold text-red-700">
                        {person.role_label}
                    </p>
                    <p className="text-xs text-slate-500">
                        {person.username || 'No employee ID'}
                    </p>
                </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
                {person.campaigns.map((item) => (
                    <span
                        key={`campaign-${item.id}`}
                        className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-bold text-red-800"
                    >
                        {item.abbreviation || item.name}
                    </span>
                ))}
                {person.teams.map((item) => (
                    <span
                        key={`team-${item.id}`}
                        className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700"
                    >
                        {item.name}
                    </span>
                ))}
                {!person.campaigns.length && !person.teams.length && (
                    <span className="text-xs text-slate-400">Unassigned</span>
                )}
            </div>
            {person.reports_to[0] && (
                <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">
                    Reports to{' '}
                    <b className="text-slate-700">
                        {person.reports_to[0].name}
                    </b>
                </p>
            )}
        </button>
    );
}

function OrganizationChart({
    leadership,
    campaigns,
    peopleById,
    unassigned,
    onOpen,
}: {
    leadership: Person[];
    campaigns: Campaign[];
    peopleById: Map<number, Person>;
    unassigned: Person[];
    onOpen: (person: Person) => void;
}) {
    return (
        <section className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <p className="mb-4 text-xs font-bold tracking-[0.18em] text-red-700 uppercase">
                    Company leadership
                </p>
                <div className="flex flex-wrap gap-3">
                    {leadership.map((person) => (
                        <OrgPerson
                            key={person.id}
                            person={person}
                            onOpen={() => onOpen(person)}
                        />
                    ))}
                    {!leadership.length && (
                        <p className="text-sm text-slate-500">
                            No active leadership accounts found.
                        </p>
                    )}
                </div>
            </div>

            <div className="grid gap-5 xl:grid-cols-2">
                {campaigns.map((campaign) => (
                    <article
                        key={campaign.id}
                        className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
                    >
                        <header className="border-b border-red-100 bg-gradient-to-r from-red-50 to-white p-5">
                            <div className="flex items-center gap-3">
                                <span className="flex size-11 items-center justify-center rounded-2xl bg-red-700 font-black text-white">
                                    {campaign.abbreviation?.slice(0, 3) ||
                                        'DVX'}
                                </span>
                                <div>
                                    <p className="text-xs font-bold text-red-700 uppercase">
                                        Campaign
                                    </p>
                                    <h2 className="text-lg font-black text-slate-950">
                                        {campaign.name}
                                    </h2>
                                </div>
                            </div>
                        </header>
                        <div className="space-y-4 p-5">
                            {campaign.teams.map((team) => {
                                const leaders = team.leader_ids
                                    .map((id) => peopleById.get(id))
                                    .filter((item): item is Person =>
                                        Boolean(item),
                                    );
                                const members = team.member_ids
                                    .map((id) => peopleById.get(id))
                                    .filter((item): item is Person =>
                                        Boolean(item),
                                    );
                                return (
                                    <div
                                        key={team.id}
                                        className="rounded-2xl border border-slate-200 p-4"
                                    >
                                        <div className="mb-3 flex items-center justify-between">
                                            <h3 className="font-black text-slate-900">
                                                {team.name}
                                            </h3>
                                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                                                {members.length} members
                                            </span>
                                        </div>
                                        <div className="space-y-3">
                                            <div>
                                                <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                                                    Reports to
                                                </p>
                                                <div className="flex flex-wrap gap-2">
                                                    {leaders.map((person) => (
                                                        <OrgPerson
                                                            key={person.id}
                                                            person={person}
                                                            compact
                                                            onOpen={() =>
                                                                onOpen(person)
                                                            }
                                                        />
                                                    ))}
                                                    {!leaders.length && (
                                                        <span className="text-xs text-amber-700">
                                                            No team leader
                                                            assigned
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="border-t border-slate-100 pt-3">
                                                <p className="mb-2 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                                                    Team members
                                                </p>
                                                <div className="flex flex-wrap gap-2">
                                                    {members.map((person) => (
                                                        <OrgPerson
                                                            key={person.id}
                                                            person={person}
                                                            compact
                                                            onOpen={() =>
                                                                onOpen(person)
                                                            }
                                                        />
                                                    ))}
                                                    {!members.length && (
                                                        <span className="text-xs text-slate-400">
                                                            No active members
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                            {!campaign.teams.length && (
                                <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                                    No teams are configured for this campaign.
                                </p>
                            )}
                        </div>
                    </article>
                ))}
            </div>

            {unassigned.length > 0 && (
                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="mb-4 font-black text-slate-900">
                        Shared services and unassigned personnel
                    </h2>
                    <div className="flex flex-wrap gap-3">
                        {unassigned.map((person) => (
                            <OrgPerson
                                key={person.id}
                                person={person}
                                onOpen={() => onOpen(person)}
                            />
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}

function OrgPerson({
    person,
    compact = false,
    onOpen,
}: {
    person: Person;
    compact?: boolean;
    onOpen: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onOpen}
            className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white text-left transition hover:border-red-200 hover:bg-red-50/40 ${compact ? 'p-2 pr-3' : 'p-3 pr-5 shadow-sm'}`}
        >
            <EmployeeAvatar
                name={person.name}
                avatar={person.avatar}
                className={compact ? 'size-9' : 'size-11'}
            />
            <span className="min-w-0">
                <span className="block max-w-52 truncate text-sm font-bold text-slate-900">
                    {person.name}
                </span>
                <span className="block text-xs text-slate-500">
                    {person.role_label}
                </span>
            </span>
        </button>
    );
}

function DetailList({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                {label}
            </p>
            <p className="mt-1 font-semibold text-slate-900">{value}</p>
        </div>
    );
}

CompanyDirectory.layout = {
    breadcrumbs: [{ title: 'Company Directory', href: '/directory' }],
};
