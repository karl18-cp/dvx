import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import PageLink from '@/components/page-link';

type Cutoff = 'mid_month' | 'month_end';
type Day = {
    minutes: number | null;
    status: string;
    paidLeave: boolean;
    overtime: boolean;
    undertime: boolean;
};
type Employee = {
    id: number;
    name: string;
    employeeId: string;
    cells: Day[];
    totalMinutes: number;
};

const hours = (minutes: number) => (minutes / 60).toFixed(2);
const shortDate = (date: string) => {
    const [year, month, day] = date.split('-');

    return `${month}/${day}/${year.slice(-2)}`;
};
const statuses: Record<string, [string, string]> = {
    absent: ['Absent', 'bg-[#ff0000] font-bold text-white'],
    ncns: ['NCNS', 'bg-[#1700ff] font-bold text-white'],
    rest_day: ['REST DAY', 'bg-[#b4a7d6] font-bold text-slate-900'],
    suspended: ['SUSPENDED', 'bg-black font-bold text-white'],
    floating: ['FLOAT', 'bg-[#00ffff] font-bold text-slate-900'],
};

function displayDay(day: Day): [string, string] {
    if (day.status === 'on_leave') {
        return day.paidLeave
            ? ['PAID LEAVE', 'bg-[#b6d7a8] font-bold text-slate-900']
            : ['LEAVE', 'bg-[#46e660] font-bold text-slate-900'];
    }

    if (statuses[day.status] && (day.minutes ?? 0) === 0) {
        return statuses[day.status];
    }

    if (day.minutes !== null) {
        const style = day.undertime
            ? 'bg-[#ffff00]'
            : day.status === 'late'
              ? 'bg-[#ff9900]'
              : day.overtime
                ? 'bg-[#f7aff7]'
                : '';

        return [hours(day.minutes), style];
    }

    return ['', ''];
}

export default function AttendanceTable({
    employees,
    month,
    cutoff,
    dates,
}: {
    employees: Employee[];
    month: string;
    cutoff: Cutoff;
    dates: string[];
}) {
    const [search, setSearch] = useState('');
    const visible = employees.filter((employee) =>
        `${employee.name} ${employee.employeeId}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
    );

    const changePeriod = (nextMonth: string, nextCutoff: Cutoff) => {
        if (nextMonth) {
            router.get(
                '/attendance',
                { view: 'table', month: nextMonth, cutoff: nextCutoff },
                { preserveState: true },
            );
        }
    };

    return (
        <>
            <Head title="Attendance Table" />
            <main className="min-w-0 space-y-5 p-4 sm:p-6 lg:p-8">
                <nav
                    aria-label="Attendance views"
                    className="flex flex-wrap gap-2 text-sm font-semibold"
                >
                    <PageLink
                        href="/attendance"
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-slate-800 hover:bg-slate-50"
                    >
                        Daily Attendance
                    </PageLink>
                    <span
                        aria-current="page"
                        className="rounded-lg bg-[#305e4e] px-4 py-2 text-white"
                    >
                        Attendance Table
                    </span>
                </nav>
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold text-slate-950">
                            Attendance Table
                        </h1>
                        <p className="mt-1 text-sm text-slate-700">
                            {shortDate(dates[0])} to{' '}
                            {shortDate(dates[dates.length - 1])} · Worked hours
                        </p>
                    </div>
                    <div className="flex flex-wrap items-end gap-3">
                        <label className="grid gap-1 text-sm font-semibold">
                            Payroll month
                            <input
                                type="month"
                                value={month}
                                onChange={(event) =>
                                    changePeriod(event.target.value, cutoff)
                                }
                                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                            />
                        </label>
                        <label className="grid gap-1 text-sm font-semibold">
                            Cutoff
                            <select
                                value={cutoff}
                                onChange={(event) =>
                                    changePeriod(
                                        month,
                                        event.target.value as Cutoff,
                                    )
                                }
                                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                            >
                                <option value="mid_month">26–10</option>
                                <option value="month_end">11–25</option>
                            </select>
                        </label>
                        <label className="grid gap-1 text-sm font-semibold">
                            Employee
                            <input
                                type="search"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search name or ID"
                                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
                            />
                        </label>
                    </div>
                </header>
                <div
                    role="region"
                    tabIndex={0}
                    aria-label="Daily hours by employee"
                    className="max-h-[70vh] overflow-auto rounded border border-[#305e4e] bg-white"
                >
                    <table className="w-full border-separate border-spacing-0 text-center text-sm text-slate-900">
                        <thead className="sticky top-0 z-20 bg-[#305e4e] text-white">
                            <tr>
                                <th
                                    scope="col"
                                    className="sticky left-0 z-10 min-w-48 border-r border-white/30 bg-[#305e4e] px-3 py-2"
                                >
                                    EMPLOYEE
                                </th>
                                {dates.map((date) => (
                                    <th
                                        key={date}
                                        scope="col"
                                        className="min-w-24 px-2 py-2 whitespace-nowrap"
                                    >
                                        {shortDate(date)}
                                    </th>
                                ))}
                                <th
                                    scope="col"
                                    className="sticky right-0 z-10 min-w-24 border-l border-white/30 bg-[#305e4e] px-2 py-2"
                                >
                                    TOTAL
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map((employee) => (
                                <tr
                                    key={employee.id}
                                    className="even:bg-[#f3f6f6]"
                                >
                                    <th
                                        scope="row"
                                        title={employee.employeeId}
                                        className="sticky left-0 z-10 border-r border-[#305e4e] bg-[#fce5cd] px-3 py-1.5 text-left font-medium"
                                    >
                                        {employee.name}
                                    </th>
                                    {employee.cells.map((day, index) => {
                                        const [label, style] = displayDay(day);

                                        return (
                                            <td
                                                key={dates[index]}
                                                aria-label={
                                                    label || 'No recorded hours'
                                                }
                                                className={`${style} px-2 py-1.5 whitespace-nowrap tabular-nums`}
                                            >
                                                {label}
                                            </td>
                                        );
                                    })}
                                    <td className="sticky right-0 z-10 border-l border-slate-300 bg-[#f3f6f6] px-2 py-1.5 text-base font-bold tabular-nums">
                                        {hours(employee.totalMinutes)}
                                    </td>
                                </tr>
                            ))}
                            {visible.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={dates.length + 2}
                                        className="py-8"
                                    >
                                        No employees match your search.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
                <p className="text-xs text-slate-600">
                    Blank cells have no recorded hours. Worked hours exclude
                    breaks and paid leave credits.
                </p>
            </main>
        </>
    );
}

AttendanceTable.layout = {
    breadcrumbs: [
        { title: 'Attendance Table', href: '/attendance?view=table' },
    ],
};
