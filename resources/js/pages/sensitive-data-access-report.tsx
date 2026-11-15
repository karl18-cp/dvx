import { Head, router } from '@inertiajs/react';
import {
    Banknote,
    CalendarDays,
    Download,
    Eye,
    FileSignature,
    Fingerprint,
    Search,
    ShieldAlert,
    ShieldCheck,
    UserRoundSearch,
    UsersRound,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import EmployeeAvatar from '@/components/employee-avatar';
import Link from '@/components/page-link';

type Person = {
    id: number;
    name: string;
    username: string;
    role: string;
    avatar: string;
};
type AccessLog = {
    id: number;
    data_type: string;
    action: string;
    target_type: string | null;
    target_id: number | null;
    context: string | null;
    route_name: string | null;
    ip_address: string | null;
    user_agent: string | null;
    metadata: Record<string, unknown> | null;
    accessed_at: string;
    actor: Person | null;
    subject: Person | null;
};
type Props = {
    logs: {
        data: AccessLog[];
        total: number;
        last_page: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    filters: {
        data_type: string;
        action: string;
        actor_id: string | number;
        subject_user_id: string | number;
        date_from: string;
        date_to: string;
        search: string;
    };
    users: Person[];
    summary: {
        today: number;
        last_seven_days: number;
        unique_viewers: number;
        biometric_uses: number;
    };
};

const types: Record<
    string,
    { label: string; icon: typeof Eye; style: string }
> = {
    bank_information: {
        label: 'Bank information',
        icon: Banknote,
        style: 'bg-emerald-100 text-emerald-800',
    },
    contract: {
        label: 'Contract',
        icon: FileSignature,
        style: 'bg-violet-100 text-violet-800',
    },
    salary: {
        label: 'Salary & payroll',
        icon: Banknote,
        style: 'bg-blue-100 text-blue-800',
    },
    resume: {
        label: 'Applicant resume',
        icon: Download,
        style: 'bg-amber-100 text-amber-800',
    },
    biometric: {
        label: 'Biometric record',
        icon: Fingerprint,
        style: 'bg-red-100 text-red-800',
    },
    access_report: {
        label: 'Access report',
        icon: ShieldCheck,
        style: 'bg-slate-100 text-slate-800',
    },
};
const actionLabels: Record<string, string> = {
    list: 'List opened',
    view: 'Record viewed',
    preview: 'Document previewed',
    download: 'Downloaded',
    system_verification: 'Used for verification',
    report_view: 'Report opened',
};
const formatDate = (value: string) =>
    new Intl.DateTimeFormat('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'medium',
    }).format(new Date(value));
const roleLabel = (value: string) =>
    value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function SensitiveDataAccessReport({
    logs,
    filters,
    users,
    summary,
}: Props) {
    const [search, setSearch] = useState(filters.search);
    const apply = (changes: Record<string, string | number>) =>
        router.get(
            '/sensitive-data-access',
            { ...filters, search, ...changes },
            { preserveState: true, replace: true },
        );
    return (
        <>
            <Head title="Sensitive Data Access" />
            <main className="min-h-full bg-[radial-gradient(circle_at_top_right,#fee2e2_0,transparent_28%),linear-gradient(145deg,#fff_0%,#fff9f9_55%,#f8fafc_100%)] px-5 py-8 lg:px-10">
                <section className="mx-auto max-w-[1600px]">
                    <header>
                        <p className="text-xs font-black tracking-[.23em] text-red-700 uppercase">
                            Security and privacy oversight
                        </p>
                        <h1 className="mt-2 flex items-center gap-3 text-3xl font-black text-slate-950 lg:text-4xl">
                            <ShieldAlert className="text-red-700" size={36} />
                            Sensitive Data Access Reports
                        </h1>
                        <p className="mt-2 max-w-3xl text-slate-600">
                            An immutable record of who opened bank details,
                            contracts, salary data, resumes, biometric records,
                            and this report.
                        </p>
                    </header>
                    <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            icon={Eye}
                            label="Accesses today"
                            value={summary.today}
                        />
                        <Metric
                            icon={CalendarDays}
                            label="Last 7 days"
                            value={summary.last_seven_days}
                        />
                        <Metric
                            icon={UsersRound}
                            label="Unique viewers · 30 days"
                            value={summary.unique_viewers}
                        />
                        <Metric
                            icon={Fingerprint}
                            label="Biometric uses · this month"
                            value={summary.biometric_uses}
                        />
                    </div>
                    <section className="mt-7 overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
                        <div className="border-b border-slate-200 p-5">
                            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-[minmax(220px,1fr)_180px_180px_210px_210px_150px_150px]">
                                <form
                                    onSubmit={(event) => {
                                        event.preventDefault();
                                        apply({ search });
                                    }}
                                    className="relative"
                                >
                                    <Search
                                        className="absolute top-3.5 left-3 text-slate-400"
                                        size={18}
                                    />
                                    <input
                                        value={search}
                                        onChange={(e) =>
                                            setSearch(e.target.value)
                                        }
                                        placeholder="Search viewer, subject, IP, or context"
                                        className="h-11 w-full rounded-xl border border-slate-200 pl-10 text-sm outline-none focus:border-red-400"
                                    />
                                </form>
                                <Filter
                                    value={filters.data_type}
                                    onChange={(value) =>
                                        apply({ data_type: value })
                                    }
                                >
                                    <option value="">All data types</option>
                                    {Object.entries(types).map(
                                        ([key, value]) => (
                                            <option key={key} value={key}>
                                                {value.label}
                                            </option>
                                        ),
                                    )}
                                </Filter>
                                <Filter
                                    value={filters.action}
                                    onChange={(value) =>
                                        apply({ action: value })
                                    }
                                >
                                    <option value="">All actions</option>
                                    {Object.entries(actionLabels).map(
                                        ([key, value]) => (
                                            <option key={key} value={key}>
                                                {value}
                                            </option>
                                        ),
                                    )}
                                </Filter>
                                <Filter
                                    value={String(filters.actor_id)}
                                    onChange={(value) =>
                                        apply({ actor_id: value })
                                    }
                                >
                                    <option value="">All viewers</option>
                                    {users.map((user) => (
                                        <option key={user.id} value={user.id}>
                                            {user.name} · {user.username}
                                        </option>
                                    ))}
                                </Filter>
                                <Filter
                                    value={String(filters.subject_user_id)}
                                    onChange={(value) =>
                                        apply({ subject_user_id: value })
                                    }
                                >
                                    <option value="">All subjects</option>
                                    {users.map((user) => (
                                        <option key={user.id} value={user.id}>
                                            {user.name} · {user.username}
                                        </option>
                                    ))}
                                </Filter>
                                <input
                                    type="date"
                                    value={filters.date_from}
                                    onChange={(e) =>
                                        apply({ date_from: e.target.value })
                                    }
                                    aria-label="From date"
                                    className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-700 outline-none focus:border-red-400"
                                />
                                <input
                                    type="date"
                                    value={filters.date_to}
                                    onChange={(e) =>
                                        apply({ date_to: e.target.value })
                                    }
                                    aria-label="To date"
                                    className="h-11 rounded-xl border border-slate-200 px-3 text-sm font-bold text-slate-700 outline-none focus:border-red-400"
                                />
                            </div>
                        </div>
                        {logs.data.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[1180px] text-left">
                                    <thead className="bg-slate-50 text-xs font-black tracking-wider text-slate-500 uppercase">
                                        <tr>
                                            <th className="px-5 py-4">
                                                Viewer
                                            </th>
                                            <th className="px-5 py-4">
                                                Sensitive data
                                            </th>
                                            <th className="px-5 py-4">
                                                Action
                                            </th>
                                            <th className="px-5 py-4">
                                                Affected person
                                            </th>
                                            <th className="px-5 py-4">
                                                Context
                                            </th>
                                            <th className="px-5 py-4">
                                                Network
                                            </th>
                                            <th className="px-5 py-4">Time</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {logs.data.map((log) => {
                                            const item =
                                                types[log.data_type] ??
                                                types.access_report;
                                            const Icon = item.icon;
                                            return (
                                                <tr
                                                    key={log.id}
                                                    className="align-top hover:bg-slate-50"
                                                >
                                                    <td className="px-5 py-4">
                                                        <div className="flex items-center gap-3">
                                                            {log.actor ? (
                                                                <EmployeeAvatar
                                                                    name={
                                                                        log
                                                                            .actor
                                                                            .name
                                                                    }
                                                                    avatar={
                                                                        log
                                                                            .actor
                                                                            .avatar
                                                                    }
                                                                    className="size-10"
                                                                />
                                                            ) : (
                                                                <span className="grid size-10 place-items-center rounded-full bg-slate-100">
                                                                    <UserRoundSearch
                                                                        size={
                                                                            18
                                                                        }
                                                                    />
                                                                </span>
                                                            )}
                                                            <div>
                                                                <p className="font-black text-slate-900">
                                                                    {log.actor
                                                                        ?.name ??
                                                                        'Deleted account'}
                                                                </p>
                                                                <p className="text-xs text-slate-500">
                                                                    {log.actor
                                                                        ? `${log.actor.username} · ${roleLabel(log.actor.role)}`
                                                                        : 'Account unavailable'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <span
                                                            className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-black ${item.style}`}
                                                        >
                                                            <Icon size={15} />
                                                            {item.label}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-4 text-sm font-bold text-slate-700">
                                                        {actionLabels[
                                                            log.action
                                                        ] ??
                                                            roleLabel(
                                                                log.action,
                                                            )}
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <p className="text-sm font-bold text-slate-800">
                                                            {log.subject
                                                                ?.name ??
                                                                'Not employee-specific'}
                                                        </p>
                                                        {log.subject && (
                                                            <p className="text-xs text-slate-500">
                                                                {
                                                                    log.subject
                                                                        .username
                                                                }
                                                            </p>
                                                        )}
                                                    </td>
                                                    <td className="max-w-[280px] px-5 py-4">
                                                        <p className="text-sm font-semibold text-slate-700">
                                                            {log.context ??
                                                                'Sensitive record access'}
                                                        </p>
                                                        {log.target_id && (
                                                            <p className="mt-1 text-xs text-slate-400">
                                                                Record #
                                                                {log.target_id}
                                                            </p>
                                                        )}
                                                        <p className="mt-1 truncate text-xs text-slate-400">
                                                            {log.route_name ??
                                                                'System process'}
                                                        </p>
                                                    </td>
                                                    <td className="px-5 py-4">
                                                        <p className="font-mono text-xs font-bold text-slate-700">
                                                            {log.ip_address ??
                                                                'Internal process'}
                                                        </p>
                                                        <p
                                                            title={
                                                                log.user_agent ??
                                                                ''
                                                            }
                                                            className="mt-1 max-w-40 truncate text-xs text-slate-400"
                                                        >
                                                            {deviceLabel(
                                                                log.user_agent,
                                                            )}
                                                        </p>
                                                    </td>
                                                    <td className="px-5 py-4 text-sm font-semibold whitespace-nowrap text-slate-600">
                                                        {formatDate(
                                                            log.accessed_at,
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="grid min-h-80 place-items-center text-center">
                                <div>
                                    <ShieldCheck
                                        className="mx-auto text-red-200"
                                        size={52}
                                    />
                                    <h2 className="mt-4 text-xl font-black text-slate-900">
                                        No matching access records
                                    </h2>
                                    <p className="mt-2 text-slate-500">
                                        Sensitive-data activity will appear here
                                        as records are accessed.
                                    </p>
                                </div>
                            </div>
                        )}
                        {logs.last_page > 1 && (
                            <footer className="flex items-center justify-between border-t border-slate-200 p-4 text-sm">
                                <span className="font-semibold text-slate-500">
                                    {logs.total.toLocaleString()} access records
                                </span>
                                <div className="flex gap-2">
                                    {logs.prev_page_url && (
                                        <Link
                                            href={logs.prev_page_url}
                                            className="rounded-xl border px-4 py-2 font-bold"
                                        >
                                            Previous
                                        </Link>
                                    )}
                                    {logs.next_page_url && (
                                        <Link
                                            href={logs.next_page_url}
                                            className="rounded-xl border px-4 py-2 font-bold"
                                        >
                                            Next
                                        </Link>
                                    )}
                                </div>
                            </footer>
                        )}
                    </section>
                </section>
            </main>
        </>
    );
}

function deviceLabel(agent: string | null) {
    if (!agent) return 'Internal process';
    if (/mobile/i.test(agent)) return 'Mobile browser';
    if (/Edg\//.test(agent)) return 'Microsoft Edge';
    if (/Chrome\//.test(agent)) return 'Google Chrome';
    if (/Firefox\//.test(agent)) return 'Mozilla Firefox';
    if (/Safari\//.test(agent)) return 'Safari';
    return 'Web browser';
}
function Metric({
    icon: Icon,
    label,
    value,
}: {
    icon: typeof Eye;
    label: string;
    value: number;
}) {
    return (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
                <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-red-700">
                    <Icon size={22} />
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
function Filter({
    value,
    onChange,
    children,
}: {
    value: string;
    onChange: (value: string) => void;
    children: ReactNode;
}) {
    return (
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 outline-none focus:border-red-400"
        >
            {children}
        </select>
    );
}

SensitiveDataAccessReport.layout = {
    breadcrumbs: [
        { title: 'Sensitive Data Access', href: '/sensitive-data-access' },
    ],
};
