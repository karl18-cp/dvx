import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Clock3,
    Filter,
    LifeBuoy,
    MessageSquareText,
    Plus,
    Search,
    ShieldCheck,
    UserRound,
    X,
} from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
import { useMemo, useState } from 'react';
import EmployeeAvatar from '@/components/employee-avatar';
import Link from '@/components/page-link';

type Person = {
    id: number;
    name: string;
    username: string | null;
    role: string;
    avatar: string;
    manageable_categories?: string[];
};
type Reply = {
    id: number;
    message: string;
    is_internal: boolean;
    created_at: string;
    author: Person;
};
type Ticket = {
    id: number;
    ticket_number: string;
    requester_id: number;
    assigned_to: number | null;
    category: string;
    priority: string;
    status: string;
    subject: string;
    description: string;
    resolution_summary: string | null;
    requester: Person;
    assignee: Person | null;
    service_due_at: string;
    first_response_at: string | null;
    resolved_at: string | null;
    created_at: string;
    is_overdue: boolean;
    replies: Reply[];
};
type Props = {
    tickets: {
        data: Ticket[];
        current_page: number;
        last_page: number;
        total: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    scope: 'mine' | 'queue';
    canManage: boolean;
    manageableCategories: string[];
    handlers: Person[];
    filters: {
        category: string;
        priority: string;
        status: string;
        search: string;
    };
    summary: {
        open: number;
        in_progress: number;
        waiting: number;
        overdue: number;
    };
};

const categoryNames: Record<string, string> = {
    it: 'IT Support',
    hr: 'Human Resources',
    payroll: 'Payroll',
    facility: 'Facility',
    account_access: 'Account Access',
};
const statusNames: Record<string, string> = {
    open: 'Open',
    in_progress: 'In progress',
    waiting_for_employee: 'Waiting for employee',
    resolved: 'Resolved',
    closed: 'Closed',
};
const priorityStyle: Record<string, string> = {
    urgent: 'bg-red-100 text-red-800',
    high: 'bg-orange-100 text-orange-800',
    normal: 'bg-blue-100 text-blue-800',
    low: 'bg-slate-100 text-slate-700',
};
const input =
    'min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-100';
const formatDate = (value: string) =>
    new Intl.DateTimeFormat('en-PH', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(new Date(value));
const sentence = (value: string) =>
    value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function HelpDesk({
    tickets,
    scope,
    canManage,
    manageableCategories,
    handlers,
    filters,
    summary,
}: Props) {
    const [createOpen, setCreateOpen] = useState(false);
    const [selected, setSelected] = useState<Ticket | null>(null);
    const [search, setSearch] = useState(filters.search);
    const apply = (changes: Record<string, string>) =>
        router.get(
            '/help-desk',
            { ...filters, scope, search, ...changes },
            { preserveState: true, replace: true },
        );

    return (
        <>
            <Head title="Internal Help Desk" />
            <main className="min-h-full bg-[radial-gradient(circle_at_top_right,#fee2e2_0,transparent_28%),linear-gradient(145deg,#fff_0%,#fff9f9_55%,#f8fafc_100%)] px-5 py-8 lg:px-10">
                <section className="mx-auto max-w-[1500px]">
                    <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                        <div>
                            <p className="text-xs font-black tracking-[.23em] text-red-700 uppercase">
                                Employee support center
                            </p>
                            <h1 className="mt-2 flex items-center gap-3 text-3xl font-black text-slate-950 lg:text-4xl">
                                <LifeBuoy className="text-red-700" size={36} />
                                Internal Help Desk
                            </h1>
                            <p className="mt-2 max-w-2xl text-slate-600">
                                Request help from IT, HR, payroll, facility, or
                                account-access teams and track every service
                                deadline.
                            </p>
                        </div>
                        <button
                            onClick={() => setCreateOpen(true)}
                            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 px-5 font-bold text-white shadow-lg shadow-red-200 hover:bg-red-800"
                        >
                            <Plus size={19} />
                            New support ticket
                        </button>
                    </header>

                    <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            icon={LifeBuoy}
                            label="Open"
                            value={summary.open}
                        />
                        <Metric
                            icon={Clock3}
                            label="In progress"
                            value={summary.in_progress}
                        />
                        <Metric
                            icon={MessageSquareText}
                            label="Awaiting response"
                            value={summary.waiting}
                        />
                        <Metric
                            icon={AlertTriangle}
                            label="Overdue"
                            value={summary.overdue}
                            danger={summary.overdue > 0}
                        />
                    </div>

                    <section className="mt-7 overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 xl:flex-row xl:items-center xl:justify-between">
                            <div className="flex w-fit gap-1 rounded-2xl bg-slate-100 p-1">
                                <Link
                                    href="/help-desk?scope=mine"
                                    className={`rounded-xl px-4 py-2 text-sm font-black ${scope === 'mine' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
                                >
                                    My tickets
                                </Link>
                                {canManage && (
                                    <Link
                                        href="/help-desk?scope=queue"
                                        className={`rounded-xl px-4 py-2 text-sm font-black ${scope === 'queue' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
                                    >
                                        Department queue
                                    </Link>
                                )}
                            </div>
                            <div className="grid flex-1 gap-2 sm:grid-cols-2 xl:max-w-4xl xl:grid-cols-[1fr_170px_150px_170px]">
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
                                        placeholder="Search ticket, subject, or employee"
                                        className="h-11 w-full rounded-xl border border-slate-200 pl-10 text-sm outline-none focus:border-red-400"
                                    />
                                </form>
                                <FilterSelect
                                    value={filters.category}
                                    onChange={(value) =>
                                        apply({ category: value })
                                    }
                                >
                                    <option value="">All departments</option>
                                    {Object.entries(categoryNames)
                                        .filter(
                                            ([key]) =>
                                                scope === 'mine' ||
                                                manageableCategories.includes(
                                                    key,
                                                ),
                                        )
                                        .map(([key, name]) => (
                                            <option key={key} value={key}>
                                                {name}
                                            </option>
                                        ))}
                                </FilterSelect>
                                <FilterSelect
                                    value={filters.priority}
                                    onChange={(value) =>
                                        apply({ priority: value })
                                    }
                                >
                                    <option value="">All priorities</option>
                                    {['urgent', 'high', 'normal', 'low'].map(
                                        (item) => (
                                            <option key={item} value={item}>
                                                {sentence(item)}
                                            </option>
                                        ),
                                    )}
                                </FilterSelect>
                                <FilterSelect
                                    value={filters.status}
                                    onChange={(value) =>
                                        apply({ status: value })
                                    }
                                >
                                    <option value="">All statuses</option>
                                    {Object.entries(statusNames).map(
                                        ([key, name]) => (
                                            <option key={key} value={key}>
                                                {name}
                                            </option>
                                        ),
                                    )}
                                </FilterSelect>
                            </div>
                        </div>

                        {tickets.data.length ? (
                            <div className="divide-y divide-slate-100">
                                {tickets.data.map((ticket) => (
                                    <button
                                        key={ticket.id}
                                        type="button"
                                        onClick={() => setSelected(ticket)}
                                        className="grid w-full gap-4 px-5 py-5 text-left transition hover:bg-slate-50 lg:grid-cols-[minmax(0,1fr)_180px_170px_180px] lg:items-center"
                                    >
                                        <div className="flex min-w-0 items-start gap-4">
                                            <span
                                                className={`mt-1 grid size-11 shrink-0 place-items-center rounded-2xl ${ticket.is_overdue ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}
                                            >
                                                {ticket.is_overdue ? (
                                                    <AlertTriangle size={21} />
                                                ) : (
                                                    <LifeBuoy size={21} />
                                                )}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-xs font-black tracking-wider text-red-700">
                                                        {ticket.ticket_number}
                                                    </span>
                                                    <span
                                                        className={`rounded-full px-2.5 py-1 text-[11px] font-black uppercase ${priorityStyle[ticket.priority]}`}
                                                    >
                                                        {ticket.priority}
                                                    </span>
                                                </div>
                                                <p className="mt-1 truncate text-base font-black text-slate-950">
                                                    {ticket.subject}
                                                </p>
                                                <p className="mt-1 text-sm text-slate-500">
                                                    {scope === 'queue'
                                                        ? `${ticket.requester.name} · `
                                                        : ''}
                                                    {ticket.replies.length}{' '}
                                                    replies
                                                </p>
                                            </div>
                                        </div>
                                        <Cell
                                            label="Department"
                                            value={
                                                categoryNames[ticket.category]
                                            }
                                        />
                                        <div>
                                            <p className="text-xs font-bold text-slate-400 uppercase">
                                                Status
                                            </p>
                                            <span className="mt-1 inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-black text-slate-700">
                                                {statusNames[ticket.status]}
                                            </span>
                                        </div>
                                        <div>
                                            <p className="text-xs font-bold text-slate-400 uppercase">
                                                Service deadline
                                            </p>
                                            <p
                                                className={`mt-1 text-sm font-bold ${ticket.is_overdue ? 'text-red-700' : 'text-slate-700'}`}
                                            >
                                                {formatDate(
                                                    ticket.service_due_at,
                                                )}
                                            </p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <div className="grid min-h-80 place-items-center px-5 text-center">
                                <div>
                                    <LifeBuoy
                                        className="mx-auto text-red-200"
                                        size={50}
                                    />
                                    <h2 className="mt-4 text-xl font-black text-slate-900">
                                        No support tickets found
                                    </h2>
                                    <p className="mt-2 text-slate-500">
                                        Create a ticket or adjust the current
                                        filters.
                                    </p>
                                </div>
                            </div>
                        )}

                        {tickets.last_page > 1 && (
                            <footer className="flex items-center justify-between border-t border-slate-200 p-4 text-sm">
                                <span className="font-semibold text-slate-500">
                                    {tickets.total} tickets
                                </span>
                                <div className="flex gap-2">
                                    {tickets.prev_page_url && (
                                        <Link
                                            href={tickets.prev_page_url}
                                            className="rounded-xl border px-4 py-2 font-bold"
                                        >
                                            Previous
                                        </Link>
                                    )}
                                    {tickets.next_page_url && (
                                        <Link
                                            href={tickets.next_page_url}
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
            {createOpen && (
                <CreateTicket onClose={() => setCreateOpen(false)} />
            )}
            {selected && (
                <TicketDetail
                    ticket={selected}
                    canManage={scope === 'queue'}
                    handlers={handlers}
                    onClose={() => setSelected(null)}
                />
            )}
        </>
    );
}

function Metric({
    icon: Icon,
    label,
    value,
    danger = false,
}: {
    icon: typeof LifeBuoy;
    label: string;
    value: number;
    danger?: boolean;
}) {
    return (
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-4">
                <span
                    className={`grid size-12 place-items-center rounded-2xl ${danger ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-700'}`}
                >
                    <Icon size={22} />
                </span>
                <div>
                    <p className="text-sm font-semibold text-slate-500">
                        {label}
                    </p>
                    <p className="text-2xl font-black text-slate-950">
                        {value}
                    </p>
                </div>
            </div>
        </div>
    );
}
function Cell({ label, value }: { label: string; value: string }) {
    return (
        <div>
            <p className="text-xs font-bold text-slate-400 uppercase">
                {label}
            </p>
            <p className="mt-1 text-sm font-bold text-slate-700">{value}</p>
        </div>
    );
}
function FilterSelect({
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

function CreateTicket({ onClose }: { onClose: () => void }) {
    const form = useForm({
        request_key: crypto.randomUUID(),
        category: 'it',
        priority: 'normal',
        subject: '',
        description: '',
    });
    const submit = (event: FormEvent) => {
        event.preventDefault();
        form.post('/help-desk', { preserveScroll: true, onSuccess: onClose });
    };
    return (
        <Modal
            title="New support ticket"
            subtitle="Choose the right department so your request reaches the correct team."
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <div className="grid gap-5 p-6 sm:grid-cols-2">
                    <Field label="Department" error={form.errors.category}>
                        <select
                            value={form.data.category}
                            onChange={(e) =>
                                form.setData('category', e.target.value)
                            }
                            className={input}
                        >
                            {Object.entries(categoryNames).map(
                                ([key, name]) => (
                                    <option key={key} value={key}>
                                        {name}
                                    </option>
                                ),
                            )}
                        </select>
                    </Field>
                    <Field label="Priority" error={form.errors.priority}>
                        <select
                            value={form.data.priority}
                            onChange={(e) =>
                                form.setData('priority', e.target.value)
                            }
                            className={input}
                        >
                            <option value="low">Low · 72 hours</option>
                            <option value="normal">Normal · 24 hours</option>
                            <option value="high">High · 8 hours</option>
                            <option value="urgent">Urgent · 4 hours</option>
                        </select>
                    </Field>
                    <div className="sm:col-span-2">
                        <Field label="Subject" error={form.errors.subject}>
                            <input
                                value={form.data.subject}
                                onChange={(e) =>
                                    form.setData('subject', e.target.value)
                                }
                                className={input}
                                maxLength={180}
                                placeholder="Brief summary of the issue"
                                required
                            />
                        </Field>
                    </div>
                    <div className="sm:col-span-2">
                        <Field
                            label="What do you need help with?"
                            error={form.errors.description}
                        >
                            <textarea
                                value={form.data.description}
                                onChange={(e) =>
                                    form.setData('description', e.target.value)
                                }
                                className={`${input} resize-none`}
                                rows={6}
                                maxLength={5000}
                                placeholder="Include relevant details, what you expected, and what happened."
                                required
                            />
                        </Field>
                    </div>
                </div>
                <ModalFooter
                    onCancel={onClose}
                    processing={form.processing}
                    label="Submit ticket"
                />
            </form>
        </Modal>
    );
}

function TicketDetail({
    ticket,
    canManage,
    handlers,
    onClose,
}: {
    ticket: Ticket;
    canManage: boolean;
    handlers: Person[];
    onClose: () => void;
}) {
    const reply = useForm({ message: '', is_internal: false });
    const update = useForm({
        status: ticket.status,
        priority: ticket.priority,
        assigned_to: ticket.assigned_to ? String(ticket.assigned_to) : '',
        resolution_summary: ticket.resolution_summary ?? '',
    });
    const eligibleHandlers = useMemo(
        () =>
            handlers.filter((person) =>
                person.manageable_categories?.includes(ticket.category),
            ),
        [handlers, ticket.category],
    );
    const sendReply = (event: FormEvent) => {
        event.preventDefault();
        reply.post(`/help-desk/${ticket.id}/replies`, {
            preserveScroll: true,
            onSuccess: () => {
                reply.reset();
                onClose();
            },
        });
    };
    const save = (event: FormEvent) => {
        event.preventDefault();
        update.patch(`/help-desk/${ticket.id}`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };
    return (
        <Modal
            title={`${ticket.ticket_number} · ${ticket.subject}`}
            subtitle={`${categoryNames[ticket.category]} · Opened ${formatDate(ticket.created_at)}`}
            onClose={onClose}
            wide
        >
            <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,.7fr)]">
                <div>
                    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                        <div className="flex flex-wrap gap-2">
                            <span
                                className={`rounded-full px-3 py-1 text-xs font-black uppercase ${priorityStyle[ticket.priority]}`}
                            >
                                {ticket.priority}
                            </span>
                            <span className="rounded-full bg-white px-3 py-1 text-xs font-black text-slate-700">
                                {statusNames[ticket.status]}
                            </span>
                            {ticket.is_overdue && (
                                <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-black text-red-700">
                                    Overdue
                                </span>
                            )}
                        </div>
                        <p className="mt-4 leading-7 whitespace-pre-wrap text-slate-700">
                            {ticket.description}
                        </p>
                        <div className="mt-5 flex items-center gap-3 border-t border-slate-200 pt-4">
                            <EmployeeAvatar
                                name={ticket.requester.name}
                                avatar={ticket.requester.avatar}
                                className="size-10"
                            />
                            <div>
                                <p className="font-black text-slate-900">
                                    {ticket.requester.name}
                                </p>
                                <p className="text-xs text-slate-500">
                                    {ticket.requester.username}
                                </p>
                            </div>
                        </div>
                    </div>
                    <h3 className="mt-6 text-lg font-black text-slate-950">
                        Conversation
                    </h3>
                    <div className="mt-3 space-y-3">
                        {ticket.replies.map((item) => (
                            <div
                                key={item.id}
                                className={`rounded-2xl border p-4 ${item.is_internal ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-white'}`}
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <EmployeeAvatar
                                            name={item.author.name}
                                            avatar={item.author.avatar}
                                            className="size-8"
                                        />
                                        <span className="text-sm font-black text-slate-900">
                                            {item.author.name}
                                        </span>
                                        {item.is_internal && (
                                            <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-900">
                                                INTERNAL NOTE
                                            </span>
                                        )}
                                    </div>
                                    <span className="text-xs text-slate-400">
                                        {formatDate(item.created_at)}
                                    </span>
                                </div>
                                <p className="mt-3 text-sm leading-6 whitespace-pre-wrap text-slate-700">
                                    {item.message}
                                </p>
                            </div>
                        ))}
                        {!ticket.replies.length && (
                            <p className="rounded-2xl border border-dashed p-5 text-center text-sm text-slate-500">
                                No replies yet.
                            </p>
                        )}
                    </div>
                    {ticket.status !== 'closed' && (
                        <form onSubmit={sendReply} className="mt-5">
                            <textarea
                                value={reply.data.message}
                                onChange={(e) =>
                                    reply.setData('message', e.target.value)
                                }
                                rows={4}
                                className={`${input} resize-none`}
                                placeholder={
                                    canManage
                                        ? 'Reply to the employee or add an internal note…'
                                        : 'Add a reply…'
                                }
                                required
                            />
                            {canManage && (
                                <label className="mt-3 flex items-center gap-2 text-sm font-bold text-slate-600">
                                    <input
                                        type="checkbox"
                                        checked={reply.data.is_internal}
                                        onChange={(e) =>
                                            reply.setData(
                                                'is_internal',
                                                e.target.checked,
                                            )
                                        }
                                    />
                                    Internal note — hidden from employee
                                </label>
                            )}
                            <div className="mt-3 flex justify-end">
                                <button
                                    disabled={reply.processing}
                                    className="rounded-xl bg-slate-950 px-5 py-2.5 font-bold text-white disabled:opacity-50"
                                >
                                    Send reply
                                </button>
                            </div>
                        </form>
                    )}
                </div>
                <aside>
                    <div
                        className={`rounded-3xl border p-5 ${ticket.is_overdue ? 'border-red-200 bg-red-50' : 'border-slate-200 bg-white'}`}
                    >
                        <p className="text-xs font-black tracking-wider text-slate-500 uppercase">
                            Service deadline
                        </p>
                        <p
                            className={`mt-2 font-black ${ticket.is_overdue ? 'text-red-700' : 'text-slate-950'}`}
                        >
                            {formatDate(ticket.service_due_at)}
                        </p>
                        <p className="mt-2 text-sm text-slate-500">
                            {ticket.assignee
                                ? `Owned by ${ticket.assignee.name}`
                                : 'Waiting for assignment'}
                        </p>
                    </div>
                    {ticket.resolution_summary && (
                        <div className="mt-4 rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
                            <div className="flex items-center gap-2 font-black text-emerald-800">
                                <CheckCircle2 size={19} />
                                Resolution
                            </div>
                            <p className="mt-3 text-sm whitespace-pre-wrap text-emerald-900">
                                {ticket.resolution_summary}
                            </p>
                        </div>
                    )}
                    {canManage && (
                        <form
                            onSubmit={save}
                            className="mt-4 space-y-4 rounded-3xl border border-slate-200 bg-white p-5"
                        >
                            <div className="flex items-center gap-2 text-lg font-black text-slate-950">
                                <ShieldCheck
                                    size={20}
                                    className="text-red-700"
                                />
                                Service controls
                            </div>
                            <Field label="Status" error={update.errors.status}>
                                <select
                                    value={update.data.status}
                                    onChange={(e) =>
                                        update.setData('status', e.target.value)
                                    }
                                    className={input}
                                >
                                    {Object.entries(statusNames).map(
                                        ([key, name]) => (
                                            <option key={key} value={key}>
                                                {name}
                                            </option>
                                        ),
                                    )}
                                </select>
                            </Field>
                            <Field
                                label="Priority"
                                error={update.errors.priority}
                            >
                                <select
                                    value={update.data.priority}
                                    onChange={(e) =>
                                        update.setData(
                                            'priority',
                                            e.target.value,
                                        )
                                    }
                                    className={input}
                                >
                                    {['urgent', 'high', 'normal', 'low'].map(
                                        (item) => (
                                            <option key={item} value={item}>
                                                {sentence(item)}
                                            </option>
                                        ),
                                    )}
                                </select>
                            </Field>
                            <Field
                                label="Assign to"
                                error={update.errors.assigned_to}
                            >
                                <select
                                    value={update.data.assigned_to}
                                    onChange={(e) =>
                                        update.setData(
                                            'assigned_to',
                                            e.target.value,
                                        )
                                    }
                                    className={input}
                                >
                                    <option value="">Unassigned</option>
                                    {eligibleHandlers.map((person) => (
                                        <option
                                            key={person.id}
                                            value={person.id}
                                        >
                                            {person.name} ·{' '}
                                            {sentence(person.role)}
                                        </option>
                                    ))}
                                </select>
                            </Field>
                            <Field
                                label="Resolution summary"
                                error={update.errors.resolution_summary}
                            >
                                <textarea
                                    value={update.data.resolution_summary}
                                    onChange={(e) =>
                                        update.setData(
                                            'resolution_summary',
                                            e.target.value,
                                        )
                                    }
                                    rows={4}
                                    className={`${input} resize-none`}
                                    placeholder="Required when resolving or closing"
                                />
                            </Field>
                            <button
                                disabled={update.processing}
                                className="w-full rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50"
                            >
                                Save ticket
                            </button>
                        </form>
                    )}
                </aside>
            </div>
        </Modal>
    );
}

function Modal({
    title,
    subtitle,
    onClose,
    wide = false,
    children,
}: {
    title: string;
    subtitle: string;
    onClose: () => void;
    wide?: boolean;
    children: ReactNode;
}) {
    return (
        <div
            className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-3 backdrop-blur-sm"
            onMouseDown={(e) => e.target === e.currentTarget && onClose()}
        >
            <section
                className={`max-h-[94vh] w-full overflow-y-auto rounded-[30px] bg-white shadow-2xl ${wide ? 'max-w-6xl' : 'max-w-2xl'}`}
            >
                <header className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-6 py-5 backdrop-blur">
                    <div className="min-w-0">
                        <h2 className="truncate text-2xl font-black text-slate-950">
                            {title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            {subtitle}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="grid size-10 shrink-0 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                        aria-label="Close"
                    >
                        <X />
                    </button>
                </header>
                {children}
            </section>
        </div>
    );
}
function ModalFooter({
    onCancel,
    processing,
    label,
}: {
    onCancel: () => void;
    processing: boolean;
    label: string;
}) {
    return (
        <footer className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button
                type="button"
                onClick={onCancel}
                className="rounded-xl px-5 py-3 font-bold text-slate-600 hover:bg-slate-100"
            >
                Cancel
            </button>
            <button
                disabled={processing}
                className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50"
            >
                {processing ? 'Submitting…' : label}
            </button>
        </footer>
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
                <span className="mt-1 block text-xs font-bold text-red-600">
                    {error}
                </span>
            )}
        </label>
    );
}

HelpDesk.layout = {
    breadcrumbs: [{ title: 'Internal Help Desk', href: '/help-desk' }],
};
