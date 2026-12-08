import { useForm } from '@inertiajs/react';
import {
    Alert,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    MenuItem,
    TextField,
} from '@mui/material';
import { CalendarRange, Pencil, Settings2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { money } from '@/components/training-allowance-details';

export type PayrollSetting = {
    regular_rate_cents: number;
    basic_rate_cents: number;
    fixed_allowance_cents: number;
    sss_cents: number;
    philhealth_cents: number;
    pagibig_cents: number;
    withholding_tax_cents: number;
    other_deductions_cents: number;
    notes: string | null;
};

export type PayrollEmployee = {
    id: number;
    name: string;
    username: string;
    role: string;
    status: string;
    payroll_setting: PayrollSetting | null;
};

const decimal = (cents = 0) => (cents / 100).toFixed(2);
const month = () =>
    new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
    }).format(new Date());

export default function EmployeePayrollSettings({
    employees,
}: {
    employees: PayrollEmployee[];
}) {
    const [query, setQuery] = useState('');
    const [editing, setEditing] = useState<PayrollEmployee | null>(null);
    const [batchOpen, setBatchOpen] = useState(false);
    const settings = useForm({
        regular_rate: '0.00',
        basic_rate: '0.00',
        fixed_allowance: '0.00',
        sss: '0.00',
        philhealth: '0.00',
        pagibig: '0.00',
        withholding_tax: '0.00',
        other_deductions: '0.00',
        notes: '',
    });
    const batch = useForm({
        pay_month: month(),
        payout: 'month_end',
        regular_holidays: '',
        special_holidays: '',
    });
    const filtered = useMemo(() => {
        const needle = query.trim().toLowerCase();

        return needle
            ? employees.filter((employee) =>
                  `${employee.name} ${employee.username} ${employee.role}`
                      .toLowerCase()
                      .includes(needle),
              )
            : employees;
    }, [employees, query]);
    const configured = employees.filter(
        (employee) => employee.status === 'active' && employee.payroll_setting,
    ).length;

    const edit = (employee: PayrollEmployee) => {
        const value = employee.payroll_setting;
        settings.setData({
            regular_rate: decimal(value?.regular_rate_cents),
            basic_rate: decimal(value?.basic_rate_cents),
            fixed_allowance: decimal(value?.fixed_allowance_cents),
            sss: decimal(value?.sss_cents),
            philhealth: decimal(value?.philhealth_cents),
            pagibig: decimal(value?.pagibig_cents),
            withholding_tax: decimal(value?.withholding_tax_cents),
            other_deductions: decimal(value?.other_deductions_cents),
            notes: value?.notes || '',
        });
        settings.clearErrors();
        setEditing(employee);
    };
    const input = (key: keyof typeof settings.data, label: string) => (
        <TextField
            key={key}
            size="small"
            label={label}
            value={settings.data[key]}
            error={Boolean(settings.errors[key])}
            helperText={settings.errors[key]}
            onChange={(event) => settings.setData(key, event.target.value)}
            slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        />
    );

    return (
        <div className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/70">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white p-5">
                <div>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-950">
                        <Settings2 className="size-5 text-red-700" />
                        Employee payroll setup
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                        Save rates once. Every cutoff uses attendance
                        automatically; monthly deductions apply only to the
                        month-end payout.
                    </p>
                </div>
                <Button
                    variant="contained"
                    startIcon={<CalendarRange size={18} />}
                    disabled={configured === 0}
                    onClick={() => {
                        batch.clearErrors();
                        setBatchOpen(true);
                    }}
                >
                    Prepare cutoff payroll
                </Button>
            </div>
            <div className="p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <TextField
                        size="small"
                        label="Search employees"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        sx={{ minWidth: 280 }}
                    />
                    <p className="text-sm text-slate-500">
                        {configured} active employee
                        {configured === 1 ? '' : 's'} configured
                    </p>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                    <table className="w-full min-w-[920px] text-left text-sm">
                        <thead className="bg-slate-50 text-slate-600">
                            <tr>
                                <th className="p-3">Employee</th>
                                <th className="p-3">Status</th>
                                <th className="p-3 text-right">
                                    Regular / basic rate
                                </th>
                                <th className="p-3 text-right">
                                    Allowance per cutoff
                                </th>
                                <th className="p-3 text-right">
                                    Month-end deductions
                                </th>
                                <th className="p-3 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filtered.map((employee) => {
                                const value = employee.payroll_setting;
                                const deductions = value
                                    ? value.sss_cents +
                                      value.philhealth_cents +
                                      value.pagibig_cents +
                                      value.withholding_tax_cents +
                                      value.other_deductions_cents
                                    : 0;

                                return (
                                    <tr
                                        key={employee.id}
                                        className="border-t border-slate-100"
                                    >
                                        <td className="p-3">
                                            <p className="font-semibold text-slate-950">
                                                {employee.name}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {employee.username} ·{' '}
                                                {employee.role.replaceAll(
                                                    '_',
                                                    ' ',
                                                )}
                                            </p>
                                        </td>
                                        <td className="p-3">
                                            <Chip
                                                size="small"
                                                label={employee.status.replaceAll(
                                                    '_',
                                                    ' ',
                                                )}
                                                color={
                                                    employee.status === 'active'
                                                        ? 'success'
                                                        : 'default'
                                                }
                                            />
                                        </td>
                                        <td className="p-3 text-right">
                                            {value
                                                ? `${money(value.regular_rate_cents)} / ${money(value.basic_rate_cents)}`
                                                : 'Not configured'}
                                        </td>
                                        <td className="p-3 text-right">
                                            {value
                                                ? money(
                                                      value.fixed_allowance_cents,
                                                  )
                                                : '—'}
                                        </td>
                                        <td className="p-3 text-right">
                                            {value ? money(deductions) : '—'}
                                        </td>
                                        <td className="p-3 text-right">
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                startIcon={<Pencil size={15} />}
                                                onClick={() => edit(employee)}
                                            >
                                                {value ? 'Edit' : 'Set rates'}
                                            </Button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                    {!filtered.length && (
                        <p className="p-8 text-center text-slate-500">
                            No employees match your search.
                        </p>
                    )}
                </div>
            </div>

            <Dialog
                open={Boolean(editing)}
                onClose={() => !settings.processing && setEditing(null)}
                fullWidth
                maxWidth="md"
            >
                <DialogTitle className="flex items-center justify-between gap-3">
                    <span>{editing?.name} · payroll setup</span>
                    <IconButton
                        aria-label="Close"
                        onClick={() => setEditing(null)}
                        disabled={settings.processing}
                    >
                        <X />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    <div className="grid gap-5 py-2">
                        <Alert severity="info">
                            These values remain active for future cutoffs until
                            accounting changes them. Payroll hours always come
                            from attendance.
                        </Alert>
                        <div>
                            <h3 className="mb-3 font-semibold">
                                Hourly rates and allowance
                            </h3>
                            <div className="grid gap-4 sm:grid-cols-3">
                                {input(
                                    'regular_rate',
                                    'Regular hourly rate (PHP)',
                                )}
                                {input('basic_rate', 'Basic hourly rate (PHP)')}
                                {input(
                                    'fixed_allowance',
                                    'Fixed allowance per cutoff',
                                )}
                            </div>
                        </div>
                        <div>
                            <h3 className="mb-1 font-semibold">
                                Recurring month-end deductions
                            </h3>
                            <p className="mb-3 text-sm text-slate-500">
                                These are automatically excluded from the 15th
                                payout.
                            </p>
                            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                {input('sss', 'SSS')}
                                {input('philhealth', 'PhilHealth')}
                                {input('pagibig', 'Pag-IBIG')}
                                {input(
                                    'withholding_tax',
                                    'BIR withholding tax',
                                )}
                                {input('other_deductions', 'Other deductions')}
                            </div>
                        </div>
                        <TextField
                            multiline
                            minRows={3}
                            label="Notes / explanation for other deductions"
                            value={settings.data.notes}
                            error={Boolean(settings.errors.notes)}
                            helperText={settings.errors.notes}
                            onChange={(event) =>
                                settings.setData('notes', event.target.value)
                            }
                        />
                    </div>
                </DialogContent>
                <DialogActions sx={{ p: 3 }}>
                    <Button
                        variant="contained"
                        disabled={!editing || settings.processing}
                        onClick={() =>
                            editing &&
                            settings.put(
                                `/accounting/payroll-settings/${editing.id}`,
                                {
                                    preserveScroll: true,
                                    onSuccess: () => setEditing(null),
                                },
                            )
                        }
                    >
                        Save payroll setup
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog
                open={batchOpen}
                onClose={() => !batch.processing && setBatchOpen(false)}
                fullWidth
                maxWidth="sm"
            >
                <DialogTitle className="flex items-center justify-between gap-3">
                    <span>Prepare payroll for a cutoff</span>
                    <IconButton
                        aria-label="Close"
                        onClick={() => setBatchOpen(false)}
                        disabled={batch.processing}
                    >
                        <X />
                    </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                    <div className="grid gap-5 py-2">
                        <Alert severity="info">
                            This creates attendance-linked drafts for all active
                            employees with saved payroll settings. Existing
                            cutoff entries are skipped.
                        </Alert>
                        {Object.values(batch.errors).map((message) => (
                            <Alert severity="error" key={message}>
                                {message}
                            </Alert>
                        ))}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <TextField
                                size="small"
                                type="month"
                                label="Payout month"
                                value={batch.data.pay_month}
                                onChange={(event) =>
                                    batch.setData(
                                        'pay_month',
                                        event.target.value,
                                    )
                                }
                                slotProps={{ inputLabel: { shrink: true } }}
                            />
                            <TextField
                                size="small"
                                select
                                label="Payout"
                                value={batch.data.payout}
                                onChange={(event) =>
                                    batch.setData('payout', event.target.value)
                                }
                            >
                                <MenuItem value="mid_month">
                                    15th · attendance from 26th–10th
                                </MenuItem>
                                <MenuItem value="month_end">
                                    Month end · attendance from 11th–25th
                                </MenuItem>
                            </TextField>
                        </div>
                        <HolidaySelector
                            label="Regular holidays"
                            value={batch.data.regular_holidays}
                            onChange={(value) =>
                                batch.setData('regular_holidays', value)
                            }
                        />
                        <HolidaySelector
                            label="Special non-working holidays"
                            value={batch.data.special_holidays}
                            onChange={(value) =>
                                batch.setData('special_holidays', value)
                            }
                        />
                        <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                            {configured} active configured employee
                            {configured === 1 ? '' : 's'} will be reviewed.
                            Drafts with no payable amount or an existing cutoff
                            are safely skipped.
                        </div>
                    </div>
                </DialogContent>
                <DialogActions sx={{ p: 3 }}>
                    <Button
                        variant="contained"
                        disabled={batch.processing || configured === 0}
                        onClick={() =>
                            batch.post('/accounting/payroll/batch', {
                                preserveScroll: true,
                                onSuccess: () => setBatchOpen(false),
                            })
                        }
                    >
                        Prepare all drafts
                    </Button>
                </DialogActions>
            </Dialog>
        </div>
    );
}

function HolidaySelector({
    label,
    value,
    onChange,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
}) {
    const [date, setDate] = useState('');
    const dates = value.split(',').filter(Boolean);

    return (
        <div>
            <p className="mb-2 text-sm font-semibold">{label}</p>
            <div className="flex flex-wrap items-center gap-2">
                <TextField
                    size="small"
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                />
                <Button
                    variant="outlined"
                    disabled={!date}
                    onClick={() => {
                        onChange(
                            [...new Set([...dates, date])].sort().join(','),
                        );
                        setDate('');
                    }}
                >
                    Add date
                </Button>
                {dates.map((item) => (
                    <Chip
                        key={item}
                        label={item}
                        onDelete={() =>
                            onChange(
                                dates.filter((date) => date !== item).join(','),
                            )
                        }
                    />
                ))}
            </div>
        </div>
    );
}
