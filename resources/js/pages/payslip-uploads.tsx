import { Head, router, useForm } from '@inertiajs/react';
import { Mail, Upload } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const path = '/accounting/payslip-uploads';

type Employee = {
    id: number;
    name: string;
    username: string | null;
    email: string | null;
    valid_email: boolean;
    upload: {
        filename: string;
        status: string;
        sent_at: string | null;
        revision: string;
    } | null;
};

type Workbook = {
    sheets: {
        name: string;
        payDate: string;
        periodStart: string;
        periodEnd: string;
    }[];
    sheet: string | null;
    rows: {
        number: number;
        name: string;
        net: number | null;
        gross: number | null;
        error: string | null;
        employee_id: number | null;
    }[];
};

const statusLabels: Record<string, string> = {
    draft: 'Needs review',
    pending: 'Ready to send',
    queued: 'Queued',
    sending: 'Sending',
    sent: 'Sent',
    failed: 'Delivery failed',
    interrupted: 'Delivery unconfirmed',
};

function WorkbookImport({
    workbook,
    employees,
}: {
    workbook: Workbook | null;
    employees: Employee[];
}) {
    const upload = useForm<{ workbook: File | null }>({ workbook: null });
    const worksheet = useForm({ sheet: '' });
    const generate = useForm({
        sheet: workbook?.sheet ?? '',
        exclude_deductions: false,
        matches: Object.fromEntries(
            (workbook?.rows ?? [])
                .filter((row) => !row.error && row.employee_id)
                .map((row) => [row.number, row.employee_id!]),
        ),
    });
    const error =
        upload.errors.workbook ||
        worksheet.errors.sheet ||
        Object.values(generate.errors)[0];

    return (
        <section
            className="space-y-4 rounded-2xl border bg-card p-4 sm:p-6"
            aria-label="Workbook import"
        >
            <div>
                <h2 className="text-xl font-semibold">
                    Import payroll workbook
                </h2>
                <p className="text-sm text-muted-foreground">
                    Choose a cutoff, verify employee matches, then generate PDFs
                    for review.
                </p>
            </div>
            <form
                className="flex flex-wrap gap-2"
                onSubmit={(event) => {
                    event.preventDefault();
                    upload.post(`${path}/workbook`, { preserveScroll: true });
                }}
            >
                <Input
                    className="max-w-sm"
                    type="file"
                    accept=".xlsx,.csv"
                    aria-label="Payroll workbook"
                    onChange={(event) =>
                        upload.setData(
                            'workbook',
                            event.target.files?.[0] ?? null,
                        )
                    }
                />
                <Button
                    type="submit"
                    disabled={!upload.data.workbook || upload.processing}
                >
                    Upload workbook
                </Button>
            </form>
            {workbook && (
                <form
                    className="flex flex-wrap gap-2"
                    onSubmit={(event) => {
                        event.preventDefault();
                        worksheet.post(`${path}/worksheet`, {
                            preserveScroll: true,
                        });
                    }}
                >
                    <select
                        className="rounded-md border bg-background px-3"
                        aria-label="Payroll worksheet"
                        value={worksheet.data.sheet || workbook.sheet || ''}
                        onChange={(event) =>
                            worksheet.setData('sheet', event.target.value)
                        }
                    >
                        <option value="">Choose a payroll worksheet</option>
                        {workbook.sheets.map((sheet) => (
                            <option key={sheet.name} value={sheet.name}>
                                {sheet.name} · Pay date {sheet.payDate} ·{' '}
                                {sheet.periodStart} to {sheet.periodEnd}
                            </option>
                        ))}
                    </select>
                    <Button
                        variant="outline"
                        type="submit"
                        disabled={!worksheet.data.sheet || worksheet.processing}
                    >
                        Review worksheet
                    </Button>
                </form>
            )}
            {workbook?.sheet && (
                <div className="space-y-3">
                    <h3 className="font-semibold">
                        Employee matching · {workbook.sheet}
                    </h3>
                    <div className="max-h-96 divide-y overflow-auto rounded-lg border">
                        {workbook.rows.map((row) => {
                            const net = generate.data.exclude_deductions
                                ? row.gross
                                : row.net;
                            return (
                                <div
                                    key={row.number}
                                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                                >
                                    <span>
                                        {row.name}{' '}
                                        <span className="text-muted-foreground">
                                            {' '}
                                            · Row {row.number}
                                            {net != null &&
                                                ` · PHP ${(net / 100).toFixed(2)} net`}
                                        </span>
                                    </span>
                                    {row.error ? (
                                        <span className="text-destructive">
                                            {row.error}
                                        </span>
                                    ) : (
                                        <select
                                            aria-label={`Employee match for row ${row.number}`}
                                            className="max-w-full rounded-md border bg-background p-2"
                                            value={
                                                generate.data.matches[
                                                    row.number
                                                ] ?? ''
                                            }
                                            onChange={(event) => {
                                                const matches = {
                                                    ...generate.data.matches,
                                                };
                                                if (event.target.value)
                                                    matches[row.number] =
                                                        Number(
                                                            event.target.value,
                                                        );
                                                else delete matches[row.number];
                                                generate.setData(
                                                    'matches',
                                                    matches,
                                                );
                                            }}
                                        >
                                            <option value="">
                                                Skip row / choose employee
                                            </option>
                                            {employees.map((employee) => (
                                                <option
                                                    key={employee.id}
                                                    value={employee.id}
                                                >
                                                    {employee.name} ·{' '}
                                                    {employee.username} ·{' '}
                                                    {employee.email}
                                                </option>
                                            ))}
                                        </select>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                    <label className="flex items-center gap-2 text-sm font-medium">
                        <input
                            type="checkbox"
                            checked={generate.data.exclude_deductions}
                            onChange={(event) =>
                                generate.setData(
                                    'exclude_deductions',
                                    event.target.checked,
                                )
                            }
                        />
                        Exclude deductions for this cutoff
                    </label>
                    <Button
                        disabled={
                            generate.processing ||
                            !Object.keys(generate.data.matches).length
                        }
                        onClick={() => {
                            if (
                                window.confirm(
                                    'Generate drafts for these employee matches? This replaces the current PDF for each selected employee.',
                                )
                            ) {
                                generate.post(`${path}/generate`, {
                                    preserveScroll: true,
                                });
                            }
                        }}
                    >
                        {generate.processing
                            ? 'Generating PDFs…'
                            : `Generate ${Object.keys(generate.data.matches).length} payslips`}
                    </Button>
                </div>
            )}
            {error && (
                <p role="alert" className="text-sm text-destructive">
                    {error}
                </p>
            )}
        </section>
    );
}

function EmployeeUpload({ employee }: { employee: Employee }) {
    const form = useForm<{ pdf: File | null }>({ pdf: null });
    const busy = ['queued', 'sending'].includes(employee.upload?.status ?? '');

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                const element = event.currentTarget;
                if (
                    employee.upload &&
                    !window.confirm(
                        'Replace the current PDF for this employee?',
                    )
                )
                    return;
                form.post(`${path}/${employee.id}`, {
                    preserveScroll: true,
                    onSuccess: () => {
                        form.reset();
                        element.reset();
                    },
                });
            }}
        >
            <div className="flex items-center gap-2">
                <Input
                    type="file"
                    accept="application/pdf,.pdf"
                    aria-label={`Payslip PDF for ${employee.name}`}
                    disabled={busy || form.processing}
                    onChange={(event) =>
                        form.setData('pdf', event.target.files?.[0] ?? null)
                    }
                />
                <Button
                    type="submit"
                    variant="outline"
                    disabled={busy || !form.data.pdf || form.processing}
                >
                    <Upload aria-hidden="true" />
                    {form.processing
                        ? 'Uploading…'
                        : employee.upload
                          ? 'Replace PDF'
                          : 'Upload PDF'}
                </Button>
            </div>
            {form.errors.pdf && (
                <p role="alert" className="mt-1 text-sm text-destructive">
                    {form.errors.pdf}
                </p>
            )}
        </form>
    );
}

export default function PayslipUploads({
    employees,
    workbook,
}: {
    employees: Employee[];
    workbook: Workbook | null;
}) {
    const [search, setSearch] = useState('');
    const send = useForm({});
    const [preview, setPreview] = useState<Employee | null>(null);
    const approval = useForm<{ revision: string }>({ revision: '' });
    const ready = employees.filter(
        ({ upload, valid_email }) =>
            valid_email && ['pending', 'failed'].includes(upload?.status ?? ''),
    ).length;
    const delivering = employees.some(({ upload }) =>
        ['queued', 'sending'].includes(upload?.status ?? ''),
    );
    const query = search.trim().toLowerCase();
    const visible = employees.filter(({ name, username, email }) =>
        [name, username, email].some((value) =>
            value?.toLowerCase().includes(query),
        ),
    );

    useEffect(() => {
        if (!delivering) return;
        const interval = window.setInterval(
            () => router.reload({ only: ['employees'] }),
            15000,
        );
        return () => window.clearInterval(interval);
    }, [delivering]);

    return (
        <main className="space-y-5 p-4 sm:p-8">
            <Head title="Payslip Uploads" />
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-semibold tracking-tight">
                        Payslip Uploads
                    </h1>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Upload one PDF per employee, up to 10 MB, and send each
                        file to its employee’s account email.
                    </p>
                </div>
                <Button
                    disabled={!ready || send.processing}
                    onClick={() => {
                        if (
                            window.confirm(
                                `Queue ${ready} payslip email(s) for delivery? This includes all ready employees, regardless of your search.`,
                            )
                        ) {
                            send.post(`${path}/send`, { preserveScroll: true });
                        }
                    }}
                >
                    <Mail aria-hidden="true" />
                    Send all ready payslips ({ready})
                </Button>
            </header>
            <WorkbookImport
                key={JSON.stringify(workbook)}
                workbook={workbook}
                employees={employees}
            />
            <Dialog
                open={preview !== null}
                onOpenChange={(open) => {
                    if (!open) setPreview(null);
                }}
            >
                <DialogContent className="max-w-[95vw] sm:max-w-4xl">
                    <DialogTitle>Payslip · {preview?.name}</DialogTitle>
                    {preview && (
                        <object
                            key={preview.upload?.revision}
                            data={`${path}/${preview.id}/preview?revision=${preview.upload?.revision}`}
                            type="application/pdf"
                            aria-label="Payslip PDF"
                            className="h-[68vh] w-full"
                        >
                            <a
                                href={`${path}/${preview.id}/preview?revision=${preview.upload?.revision}`}
                                target="_blank"
                                rel="noreferrer"
                                className="underline"
                            >
                                Open PDF in a new tab
                            </a>
                        </object>
                    )}
                    {preview?.upload?.status === 'draft' && (
                        <Button
                            disabled={approval.processing}
                            onClick={() => {
                                approval.post(`${path}/${preview.id}/approve`, {
                                    preserveScroll: true,
                                    onSuccess: () => setPreview(null),
                                });
                            }}
                        >
                            Approve for email
                        </Button>
                    )}
                    {approval.errors && Object.values(approval.errors)[0] && (
                        <p role="alert" className="text-destructive">
                            {Object.values(approval.errors)[0]}
                        </p>
                    )}
                </DialogContent>
            </Dialog>

            <section
                aria-label="Employee payslips"
                className="overflow-hidden rounded-2xl border bg-card"
            >
                <div className="border-b p-4">
                    <Input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search by name, employee ID, or email"
                        aria-label="Search employees"
                        className="max-w-sm"
                    />
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                        <thead className="bg-muted/50">
                            <tr>
                                {[
                                    'Employee',
                                    'Email',
                                    'Payslip and status',
                                    'Upload',
                                ].map((label) => (
                                    <th
                                        key={label}
                                        scope="col"
                                        className="px-4 py-3 font-semibold"
                                    >
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {visible.map((employee) => (
                                <tr key={employee.id}>
                                    <th
                                        scope="row"
                                        className="px-4 py-3 font-medium"
                                    >
                                        {employee.name}
                                        <span className="block text-muted-foreground">
                                            {employee.username}
                                        </span>
                                    </th>
                                    <td className="px-4 py-3">
                                        {employee.email || 'No email'}
                                        {!employee.valid_email && (
                                            <span className="block text-destructive">
                                                Valid email required
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className="font-medium">
                                            {employee.upload
                                                ? statusLabels[
                                                      employee.upload.status
                                                  ]
                                                : 'No PDF uploaded'}
                                        </span>
                                        <span className="block break-all text-muted-foreground">
                                            {employee.upload?.filename}
                                        </span>
                                        {employee.upload && (
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                className="mt-2"
                                                onClick={() => {
                                                    approval.clearErrors();
                                                    approval.setData(
                                                        'revision',
                                                        employee.upload!
                                                            .revision,
                                                    );
                                                    setPreview(employee);
                                                }}
                                            >
                                                Preview PDF
                                            </Button>
                                        )}
                                    </td>
                                    <td className="min-w-72 px-4 py-3">
                                        <EmployeeUpload employee={employee} />
                                    </td>
                                </tr>
                            ))}
                            {visible.length === 0 && (
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="p-8 text-center text-muted-foreground"
                                    >
                                        No employees found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </section>
        </main>
    );
}

PayslipUploads.layout = {
    breadcrumbs: [{ title: 'Payslip Uploads', href: path }],
};
