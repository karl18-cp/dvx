import { Head, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Archive,
    Camera,
    CheckCircle2,
    ClipboardCheck,
    Headphones,
    History,
    Laptop,
    Monitor,
    PackageCheck,
    Plus,
    Search,
    ShieldCheck,
    Smartphone,
    Undo2,
    UserPlus,
    X,
} from 'lucide-react';
import type { FormEvent, ReactNode } from 'react';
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
type Assignment = {
    id: number;
    employee_id: number;
    employee: Person;
    assigned_by: string | null;
    returned_to: string | null;
    assigned_at: string;
    expected_return_at: string | null;
    returned_at: string | null;
    condition_at_assignment: string;
    condition_at_return: string | null;
    assignment_notes: string | null;
    return_notes: string | null;
};
type Asset = {
    id: number;
    asset_tag: string;
    category: string;
    name: string;
    brand: string | null;
    model: string | null;
    serial_number: string | null;
    condition: string;
    status: string;
    purchase_date: string | null;
    purchase_cost: string | null;
    warranty_expires_at: string | null;
    warranty_expired: boolean;
    location: string | null;
    notes: string | null;
    version: number;
    active_assignment: Assignment | null;
    assignments: Assignment[];
};
type Props = {
    assets: {
        data: Asset[];
        total: number;
        last_page: number;
        prev_page_url: string | null;
        next_page_url: string | null;
    };
    canManage: boolean;
    scope: 'mine' | 'inventory';
    filters: {
        search: string;
        category: string;
        status: string;
        condition: string;
    };
    employees: Person[];
    formSuggestions: Record<
        string,
        {
            asset_tags: { previous: string; next: string }[];
            brands: string[];
            names: string[];
            locations: string[];
        }
    >;
    summary: {
        total: number;
        assigned: number;
        available: number;
        attention: number;
    };
};

const categories: Record<string, string> = {
    monitor: 'Monitor',
    system_unit: 'System Unit',
    headset: 'Headset',
    camera: 'Camera',
    id_card: 'Company ID',
    access_card: 'Access Card',
    phone: 'Phone',
    peripheral: 'Peripheral',
    other: 'Other equipment',
    computer: 'Computer (legacy)',
};
const selectableCategories = Object.entries(categories).filter(
    ([key]) => key !== 'computer',
);
const conditions = ['new', 'good', 'fair', 'damaged', 'unusable'];
const statuses = ['available', 'assigned', 'maintenance', 'retired', 'lost'];
const input =
    'min-h-12 w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-red-400 focus:ring-4 focus:ring-red-100';
const sentence = (value: string) =>
    value
        .replaceAll('_', ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
const date = (value: string) =>
    new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium' }).format(
        new Date(value),
    );
function AssetCategoryIcon({
    category,
    size,
}: {
    category: string;
    size: number;
}) {
    if (category === 'monitor') {
        return <Monitor size={size} />;
    }

    if (category === 'system_unit' || category === 'computer') {
        return <Laptop size={size} />;
    }

    if (category === 'headset') {
        return <Headphones size={size} />;
    }

    if (category === 'camera') {
        return <Camera size={size} />;
    }

    if (category === 'phone') {
        return <Smartphone size={size} />;
    }

    if (category === 'id_card' || category === 'access_card') {
        return <ShieldCheck size={size} />;
    }

    return <Archive size={size} />;
}
const statusStyle: Record<string, string> = {
    available: 'bg-emerald-100 text-emerald-800',
    assigned: 'bg-blue-100 text-blue-800',
    maintenance: 'bg-amber-100 text-amber-800',
    retired: 'bg-slate-200 text-slate-700',
    lost: 'bg-red-100 text-red-800',
};

export default function CompanyAssets({
    assets,
    canManage,
    scope,
    filters,
    employees,
    formSuggestions,
    summary,
}: Props) {
    const [createOpen, setCreateOpen] = useState(false);
    const [selected, setSelected] = useState<Asset | null>(null);
    const [search, setSearch] = useState(filters.search);
    const apply = (changes: Record<string, string>) =>
        router.get(
            '/assets',
            { ...filters, scope, search, ...changes },
            { preserveState: true, replace: true },
        );

    return (
        <>
            <Head title="Company Assets" />
            <main className="min-h-full bg-[radial-gradient(circle_at_top_left,#fee2e2_0,transparent_30%),linear-gradient(140deg,#fff_0%,#fff9f9_55%,#f8fafc_100%)] px-5 py-8 lg:px-10">
                <section className="mx-auto max-w-[1500px]">
                    <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
                        <div>
                            <p className="text-xs font-black tracking-[.23em] text-red-700 uppercase">
                                Equipment accountability
                            </p>
                            <h1 className="mt-2 flex items-center gap-3 text-3xl font-black text-slate-950 lg:text-4xl">
                                <Laptop className="text-red-700" size={36} />
                                Company Asset Tracking
                            </h1>
                            <p className="mt-2 max-w-2xl text-slate-600">
                                Track monitors, system units, headsets, cameras,
                                IDs, access cards, phones, and other equipment
                                through every assignment and return.
                            </p>
                        </div>
                        {canManage && (
                            <button
                                onClick={() => setCreateOpen(true)}
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-red-700 px-5 font-bold text-white shadow-lg shadow-red-200 hover:bg-red-800"
                            >
                                <Plus size={19} />
                                Register asset
                            </button>
                        )}
                    </header>
                    <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        <Metric
                            icon={Archive}
                            label="Total assets"
                            value={summary.total}
                        />
                        <Metric
                            icon={PackageCheck}
                            label="Assigned"
                            value={summary.assigned}
                        />
                        <Metric
                            icon={CheckCircle2}
                            label="Available"
                            value={summary.available}
                        />
                        <Metric
                            icon={AlertTriangle}
                            label="Needs attention"
                            value={summary.attention}
                            danger={summary.attention > 0}
                        />
                    </div>
                    <section className="mt-7 overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm">
                        <div className="flex flex-col gap-4 border-b border-slate-200 p-5 xl:flex-row xl:items-center xl:justify-between">
                            <div className="flex w-fit gap-1 rounded-2xl bg-slate-100 p-1">
                                <Link
                                    href="/assets?scope=mine"
                                    className={`rounded-xl px-4 py-2 text-sm font-black ${scope === 'mine' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
                                >
                                    My assets
                                </Link>
                                {canManage && (
                                    <Link
                                        href="/assets?scope=inventory"
                                        className={`rounded-xl px-4 py-2 text-sm font-black ${scope === 'inventory' ? 'bg-white text-red-700 shadow-sm' : 'text-slate-600'}`}
                                    >
                                        Asset inventory
                                    </Link>
                                )}
                            </div>
                            <div className="grid flex-1 gap-2 sm:grid-cols-2 xl:max-w-4xl xl:grid-cols-[1fr_170px_160px_150px]">
                                <form
                                    onSubmit={(e) => {
                                        e.preventDefault();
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
                                        placeholder="Search tag, serial, equipment, employee"
                                        className="h-11 w-full rounded-xl border border-slate-200 pl-10 text-sm outline-none focus:border-red-400"
                                    />
                                </form>
                                <Filter
                                    value={filters.category}
                                    onChange={(value) =>
                                        apply({ category: value })
                                    }
                                >
                                    <option value="">All categories</option>
                                    {selectableCategories.map(
                                        ([key, label]) => (
                                            <option key={key} value={key}>
                                                {label}
                                            </option>
                                        ),
                                    )}
                                </Filter>
                                <Filter
                                    value={filters.status}
                                    onChange={(value) =>
                                        apply({ status: value })
                                    }
                                >
                                    <option value="">All statuses</option>
                                    {statuses.map((value) => (
                                        <option key={value} value={value}>
                                            {sentence(value)}
                                        </option>
                                    ))}
                                </Filter>
                                <Filter
                                    value={filters.condition}
                                    onChange={(value) =>
                                        apply({ condition: value })
                                    }
                                >
                                    <option value="">All conditions</option>
                                    {conditions.map((value) => (
                                        <option key={value} value={value}>
                                            {sentence(value)}
                                        </option>
                                    ))}
                                </Filter>
                            </div>
                        </div>
                        {assets.data.length ? (
                            <div className="divide-y divide-slate-100">
                                {assets.data.map((asset) => {
                                    return (
                                        <button
                                            key={asset.id}
                                            onClick={() => setSelected(asset)}
                                            className="grid w-full gap-4 px-5 py-5 text-left transition hover:bg-slate-50 lg:grid-cols-[minmax(0,1fr)_180px_170px_200px] lg:items-center"
                                        >
                                            <div className="flex min-w-0 items-center gap-4">
                                                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-red-50 text-red-700">
                                                    <AssetCategoryIcon
                                                        category={
                                                            asset.category
                                                        }
                                                        size={23}
                                                    />
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-xs font-black tracking-wider text-red-700">
                                                        {asset.asset_tag}
                                                    </p>
                                                    <p className="mt-1 truncate font-black text-slate-950">
                                                        {asset.name}
                                                    </p>
                                                    <p className="truncate text-sm text-slate-500">
                                                        {[
                                                            asset.brand,
                                                            asset.model,
                                                            asset.serial_number,
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ') ||
                                                            categories[
                                                                asset.category
                                                            ]}
                                                    </p>
                                                </div>
                                            </div>
                                            <Cell
                                                label="Assigned to"
                                                value={
                                                    asset.active_assignment
                                                        ?.employee.name ??
                                                    'Unassigned'
                                                }
                                            />
                                            <div>
                                                <p className="text-xs font-bold text-slate-400 uppercase">
                                                    Status
                                                </p>
                                                <span
                                                    className={`mt-1 inline-flex rounded-full px-3 py-1 text-xs font-black ${statusStyle[asset.status]}`}
                                                >
                                                    {sentence(asset.status)}
                                                </span>
                                            </div>
                                            <div>
                                                <p className="text-xs font-bold text-slate-400 uppercase">
                                                    Condition
                                                </p>
                                                <p
                                                    className={`mt-1 text-sm font-black ${['damaged', 'unusable'].includes(asset.condition) ? 'text-red-700' : 'text-slate-700'}`}
                                                >
                                                    {sentence(asset.condition)}
                                                </p>
                                                {asset.warranty_expired && (
                                                    <p className="mt-1 text-xs font-bold text-amber-700">
                                                        Warranty expired
                                                    </p>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : (
                            <Empty />
                        )}
                        {assets.last_page > 1 && (
                            <footer className="flex items-center justify-between border-t border-slate-200 p-4 text-sm">
                                <span className="font-semibold text-slate-500">
                                    {assets.total} assets
                                </span>
                                <div className="flex gap-2">
                                    {assets.prev_page_url && (
                                        <Link
                                            href={assets.prev_page_url}
                                            className="rounded-xl border px-4 py-2 font-bold"
                                        >
                                            Previous
                                        </Link>
                                    )}
                                    {assets.next_page_url && (
                                        <Link
                                            href={assets.next_page_url}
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
                <AssetForm
                    onClose={() => setCreateOpen(false)}
                    suggestions={formSuggestions}
                />
            )}
            {selected && (
                <AssetDetail
                    asset={selected}
                    canManage={canManage && scope === 'inventory'}
                    employees={employees}
                    suggestions={formSuggestions}
                    onClose={() => setSelected(null)}
                />
            )}
        </>
    );
}

function AssetForm({
    onClose,
    asset,
    suggestions,
}: {
    onClose: () => void;
    asset?: Asset;
    suggestions: Props['formSuggestions'];
}) {
    const form = useForm({
        request_key: crypto.randomUUID(),
        asset_tag: asset?.asset_tag ?? '',
        category: asset?.category ?? 'monitor',
        name: asset?.name ?? '',
        brand: asset?.brand ?? '',
        model: asset?.model ?? '',
        serial_number: asset?.serial_number ?? '',
        condition: asset?.condition ?? 'good',
        status: asset?.status ?? 'available',
        purchase_date: asset?.purchase_date ?? '',
        purchase_cost: asset?.purchase_cost ?? '',
        warranty_expires_at: asset?.warranty_expires_at ?? '',
        location: asset?.location ?? '',
        notes: asset?.notes ?? '',
        version: asset?.version ?? 1,
    });
    const categorySuggestions = suggestions[form.data.category] ?? {
        asset_tags: [],
        brands: [],
        names: [],
        locations: [],
    };
    const submit = (e: FormEvent) => {
        e.preventDefault();

        if (asset) {
            form.patch(`/assets/${asset.id}`, {
                preserveScroll: true,
                onSuccess: onClose,
            });

            return;
        }

        form.post('/assets', {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Modal
            title={asset ? `Edit ${asset.asset_tag}` : 'Register company asset'}
            subtitle="Record identifiers, condition, purchase, and warranty information."
            onClose={onClose}
        >
            <form onSubmit={submit}>
                <div className="grid gap-5 p-6 sm:grid-cols-2">
                    <Field label="Asset tag" error={form.errors.asset_tag}>
                        <input
                            list="asset-tag-suggestions"
                            value={form.data.asset_tag}
                            onChange={(e) =>
                                form.setData(
                                    'asset_tag',
                                    e.target.value.toUpperCase(),
                                )
                            }
                            className={input}
                            placeholder="DVX-PC-001"
                            required
                        />
                        {!asset &&
                            categorySuggestions.asset_tags.length > 0 && (
                                <div className="mt-2">
                                    <p className="text-xs font-semibold text-slate-500">
                                        Suggested next tags
                                    </p>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {categorySuggestions.asset_tags.map(
                                            (suggestion) => (
                                                <button
                                                    type="button"
                                                    key={suggestion.next}
                                                    title={`Continues after ${suggestion.previous}`}
                                                    onClick={() =>
                                                        form.setData(
                                                            'asset_tag',
                                                            suggestion.next,
                                                        )
                                                    }
                                                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-left text-xs font-bold text-red-800 transition hover:border-red-400 hover:bg-red-100"
                                                >
                                                    {suggestion.next}
                                                </button>
                                            ),
                                        )}
                                    </div>
                                    <datalist id="asset-tag-suggestions">
                                        {categorySuggestions.asset_tags.map(
                                            (suggestion) => (
                                                <option
                                                    key={suggestion.next}
                                                    value={suggestion.next}
                                                >
                                                    After {suggestion.previous}
                                                </option>
                                            ),
                                        )}
                                    </datalist>
                                </div>
                            )}
                    </Field>
                    <Field label="Category" error={form.errors.category}>
                        <select
                            value={form.data.category}
                            onChange={(e) =>
                                form.setData('category', e.target.value)
                            }
                            className={input}
                        >
                            {asset?.category === 'computer' && (
                                <option value="computer" disabled>
                                    Computer (legacy — choose a new category)
                                </option>
                            )}
                            {selectableCategories.map(([key, label]) => (
                                <option key={key} value={key}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="Equipment name" error={form.errors.name}>
                        <input
                            list="asset-name-suggestions"
                            value={form.data.name}
                            onChange={(e) =>
                                form.setData('name', e.target.value)
                            }
                            className={input}
                            placeholder="Customer Service Workstation"
                            required
                        />
                        <SuggestionValues
                            id="asset-name-suggestions"
                            values={categorySuggestions.names}
                            onSelect={(value) => form.setData('name', value)}
                        />
                    </Field>
                    <Field label="Condition" error={form.errors.condition}>
                        <select
                            value={form.data.condition}
                            onChange={(e) =>
                                form.setData('condition', e.target.value)
                            }
                            className={input}
                        >
                            {conditions.map((value) => (
                                <option key={value} value={value}>
                                    {sentence(value)}
                                </option>
                            ))}
                        </select>
                    </Field>
                    {asset && (
                        <Field
                            label="Lifecycle status"
                            error={form.errors.status}
                        >
                            <select
                                value={form.data.status}
                                onChange={(e) =>
                                    form.setData('status', e.target.value)
                                }
                                className={input}
                                disabled={asset.status === 'assigned'}
                            >
                                {statuses
                                    .filter(
                                        (value) =>
                                            value !== 'assigned' ||
                                            asset.status === 'assigned',
                                    )
                                    .map((value) => (
                                        <option key={value} value={value}>
                                            {sentence(value)}
                                        </option>
                                    ))}
                            </select>
                        </Field>
                    )}
                    <Field label="Brand" error={form.errors.brand}>
                        <input
                            list="asset-brand-suggestions"
                            value={form.data.brand}
                            onChange={(e) =>
                                form.setData('brand', e.target.value)
                            }
                            className={input}
                        />
                        {categorySuggestions.brands.length > 0 && (
                            <>
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {categorySuggestions.brands.map((brand) => (
                                        <button
                                            type="button"
                                            key={brand}
                                            onClick={() =>
                                                form.setData('brand', brand)
                                            }
                                            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-800"
                                        >
                                            {brand}
                                        </button>
                                    ))}
                                </div>
                                <datalist id="asset-brand-suggestions">
                                    {categorySuggestions.brands.map((brand) => (
                                        <option key={brand} value={brand} />
                                    ))}
                                </datalist>
                            </>
                        )}
                    </Field>
                    <Field label="Model" error={form.errors.model}>
                        <input
                            value={form.data.model}
                            onChange={(e) =>
                                form.setData('model', e.target.value)
                            }
                            className={input}
                        />
                    </Field>
                    <Field
                        label="Serial number"
                        error={form.errors.serial_number}
                    >
                        <input
                            value={form.data.serial_number}
                            onChange={(e) =>
                                form.setData('serial_number', e.target.value)
                            }
                            className={input}
                        />
                    </Field>
                    <Field label="Location" error={form.errors.location}>
                        <input
                            list="asset-location-suggestions"
                            value={form.data.location}
                            onChange={(e) =>
                                form.setData('location', e.target.value)
                            }
                            className={input}
                            placeholder="Operations floor"
                        />
                        <SuggestionValues
                            id="asset-location-suggestions"
                            values={categorySuggestions.locations}
                            onSelect={(value) =>
                                form.setData('location', value)
                            }
                        />
                    </Field>
                    <Field
                        label="Purchase date"
                        error={form.errors.purchase_date}
                    >
                        <input
                            type="date"
                            value={form.data.purchase_date}
                            onChange={(e) =>
                                form.setData('purchase_date', e.target.value)
                            }
                            className={input}
                        />
                    </Field>
                    <Field
                        label="Purchase cost"
                        error={form.errors.purchase_cost}
                    >
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={form.data.purchase_cost}
                            onChange={(e) =>
                                form.setData('purchase_cost', e.target.value)
                            }
                            className={input}
                        />
                    </Field>
                    <Field
                        label="Warranty expires"
                        error={form.errors.warranty_expires_at}
                    >
                        <input
                            type="date"
                            value={form.data.warranty_expires_at}
                            onChange={(e) =>
                                form.setData(
                                    'warranty_expires_at',
                                    e.target.value,
                                )
                            }
                            className={input}
                        />
                    </Field>
                    <div className="sm:col-span-2">
                        <Field label="Notes" error={form.errors.notes}>
                            <textarea
                                value={form.data.notes}
                                onChange={(e) =>
                                    form.setData('notes', e.target.value)
                                }
                                rows={4}
                                className={`${input} resize-none`}
                            />
                        </Field>
                    </div>
                </div>
                <Footer
                    onClose={onClose}
                    processing={form.processing}
                    label={asset ? 'Save changes' : 'Register asset'}
                />
            </form>
        </Modal>
    );
}

function SuggestionValues({
    id,
    values,
    onSelect,
}: {
    id: string;
    values: string[];
    onSelect: (value: string) => void;
}) {
    if (values.length === 0) {
        return null;
    }

    return (
        <>
            <div className="mt-2 flex flex-wrap gap-2">
                {values.map((value) => (
                    <button
                        type="button"
                        key={value}
                        onClick={() => onSelect(value)}
                        className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-red-300 hover:bg-red-50 hover:text-red-800"
                    >
                        {value}
                    </button>
                ))}
            </div>
            <datalist id={id}>
                {values.map((value) => (
                    <option key={value} value={value} />
                ))}
            </datalist>
        </>
    );
}

function AssetDetail({
    asset,
    canManage,
    employees,
    suggestions,
    onClose,
}: {
    asset: Asset;
    canManage: boolean;
    employees: Person[];
    suggestions: Props['formSuggestions'];
    onClose: () => void;
}) {
    const [edit, setEdit] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const deletion = useForm<{ version: number; asset?: string }>({
        version: asset.version,
    });
    const assign = useForm({
        employee_id: '',
        expected_return_at: '',
        assignment_notes: '',
    });
    const returned = useForm({
        condition_at_return: asset.condition,
        next_status: 'available',
        return_notes: '',
    });

    if (confirmDelete) {
        return (
            <Modal
                title={`Delete ${asset.asset_tag}?`}
                subtitle={asset.name}
                onClose={() => !deletion.processing && setConfirmDelete(false)}
            >
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        deletion.delete(`/assets/${asset.id}`, {
                            preserveScroll: true,
                            onSuccess: onClose,
                        });
                    }}
                >
                    <div className="space-y-3 px-6 py-5 text-sm text-slate-700">
                        <p>
                            This permanently removes the asset from inventory.
                        </p>
                        {(deletion.errors.asset || deletion.errors.version) && (
                            <p role="alert" className="text-red-700">
                                {deletion.errors.asset ||
                                    deletion.errors.version}
                            </p>
                        )}
                    </div>
                    <Footer
                        onClose={() =>
                            !deletion.processing && setConfirmDelete(false)
                        }
                        processing={deletion.processing}
                        label="Delete asset"
                    />
                </form>
            </Modal>
        );
    }

    if (edit) {
        return (
            <AssetForm
                asset={asset}
                suggestions={suggestions}
                onClose={() => setEdit(false)}
            />
        );
    }

    const submitAssign = (e: FormEvent) => {
        e.preventDefault();
        assign.post(`/assets/${asset.id}/assign`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };
    const submitReturn = (e: FormEvent) => {
        e.preventDefault();
        returned.post(`/assets/${asset.id}/return`, {
            preserveScroll: true,
            onSuccess: onClose,
        });
    };

    return (
        <Modal
            wide
            title={`${asset.asset_tag} · ${asset.name}`}
            subtitle={`${categories[asset.category]} · ${sentence(asset.condition)} condition`}
            onClose={onClose}
        >
            <div className="grid gap-6 p-6 lg:grid-cols-[minmax(0,1fr)_380px]">
                <div>
                    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-5">
                        <div className="flex items-start gap-4">
                            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-red-100 text-red-700">
                                <AssetCategoryIcon
                                    category={asset.category}
                                    size={27}
                                />
                            </span>
                            <div className="grid flex-1 gap-4 sm:grid-cols-2">
                                <Cell
                                    label="Brand & model"
                                    value={
                                        [asset.brand, asset.model]
                                            .filter(Boolean)
                                            .join(' ') || 'Not recorded'
                                    }
                                />
                                <Cell
                                    label="Serial number"
                                    value={
                                        asset.serial_number || 'Not recorded'
                                    }
                                />
                                <Cell
                                    label="Location"
                                    value={asset.location || 'Not recorded'}
                                />
                                <Cell
                                    label="Warranty"
                                    value={
                                        asset.warranty_expires_at
                                            ? `${date(asset.warranty_expires_at)}${asset.warranty_expired ? ' · Expired' : ''}`
                                            : 'Not recorded'
                                    }
                                />
                            </div>
                        </div>
                        {asset.notes && (
                            <p className="mt-5 border-t border-slate-200 pt-4 text-sm leading-6 text-slate-600">
                                {asset.notes}
                            </p>
                        )}
                    </div>
                    <h3 className="mt-6 flex items-center gap-2 text-lg font-black text-slate-950">
                        <History size={20} className="text-red-700" />
                        Assignment history
                    </h3>
                    <div className="mt-3 space-y-3">
                        {asset.assignments.map((item) => (
                            <div
                                key={item.id}
                                className="rounded-2xl border border-slate-200 p-4"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-3">
                                        <EmployeeAvatar
                                            name={item.employee.name}
                                            avatar={item.employee.avatar}
                                            className="size-10"
                                        />
                                        <div>
                                            <p className="font-black text-slate-900">
                                                {item.employee.name}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {item.employee.username}
                                            </p>
                                        </div>
                                    </div>
                                    <span
                                        className={`rounded-full px-3 py-1 text-xs font-black ${item.returned_at ? 'bg-slate-100 text-slate-700' : 'bg-blue-100 text-blue-800'}`}
                                    >
                                        {item.returned_at
                                            ? 'Returned'
                                            : 'Currently assigned'}
                                    </span>
                                </div>
                                <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                                    <Cell
                                        label="Assigned"
                                        value={date(item.assigned_at)}
                                    />
                                    <Cell
                                        label="Expected return"
                                        value={
                                            item.expected_return_at
                                                ? date(item.expected_return_at)
                                                : 'No set date'
                                        }
                                    />
                                    {item.returned_at && (
                                        <>
                                            <Cell
                                                label="Returned"
                                                value={date(item.returned_at)}
                                            />
                                            <Cell
                                                label="Return condition"
                                                value={sentence(
                                                    item.condition_at_return ??
                                                        '',
                                                )}
                                            />
                                        </>
                                    )}
                                </div>
                                {item.assignment_notes && (
                                    <p className="mt-3 text-sm text-slate-600">
                                        Assignment: {item.assignment_notes}
                                    </p>
                                )}
                                {item.return_notes && (
                                    <p className="mt-2 text-sm text-slate-600">
                                        Return: {item.return_notes}
                                    </p>
                                )}
                            </div>
                        ))}
                        {!asset.assignments.length && (
                            <p className="rounded-2xl border border-dashed p-5 text-center text-slate-500">
                                No assignment history.
                            </p>
                        )}
                    </div>
                </div>
                <aside>
                    {asset.active_assignment ? (
                        <div className="rounded-3xl border border-blue-200 bg-blue-50 p-5">
                            <p className="text-xs font-black tracking-wider text-blue-700 uppercase">
                                Currently assigned to
                            </p>
                            <div className="mt-4 flex items-center gap-3">
                                <EmployeeAvatar
                                    name={asset.active_assignment.employee.name}
                                    avatar={
                                        asset.active_assignment.employee.avatar
                                    }
                                    className="size-12"
                                />
                                <div>
                                    <p className="font-black text-slate-950">
                                        {asset.active_assignment.employee.name}
                                    </p>
                                    <p className="text-sm text-slate-500">
                                        {
                                            asset.active_assignment.employee
                                                .username
                                        }
                                    </p>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-5">
                            <div className="flex items-center gap-2 font-black text-emerald-800">
                                <PackageCheck size={20} />
                                Available for assignment
                            </div>
                        </div>
                    )}
                    {canManage && (
                        <>
                            {asset.status === 'available' &&
                                !asset.active_assignment && (
                                    <form
                                        onSubmit={submitAssign}
                                        className="mt-4 space-y-4 rounded-3xl border border-slate-200 p-5"
                                    >
                                        <h3 className="flex items-center gap-2 font-black text-slate-950">
                                            <UserPlus size={19} />
                                            Assign equipment
                                        </h3>
                                        <Field
                                            label="Employee"
                                            error={assign.errors.employee_id}
                                        >
                                            <select
                                                value={assign.data.employee_id}
                                                onChange={(e) =>
                                                    assign.setData(
                                                        'employee_id',
                                                        e.target.value,
                                                    )
                                                }
                                                className={input}
                                                required
                                            >
                                                <option value="">
                                                    Select employee
                                                </option>
                                                {employees.map((person) => (
                                                    <option
                                                        key={person.id}
                                                        value={person.id}
                                                    >
                                                        {person.name} ·{' '}
                                                        {person.username}
                                                    </option>
                                                ))}
                                            </select>
                                        </Field>
                                        <Field
                                            label="Expected return"
                                            error={
                                                assign.errors.expected_return_at
                                            }
                                        >
                                            <input
                                                type="date"
                                                value={
                                                    assign.data
                                                        .expected_return_at
                                                }
                                                onChange={(e) =>
                                                    assign.setData(
                                                        'expected_return_at',
                                                        e.target.value,
                                                    )
                                                }
                                                className={input}
                                            />
                                        </Field>
                                        <Field
                                            label="Handoff notes"
                                            error={
                                                assign.errors.assignment_notes
                                            }
                                        >
                                            <textarea
                                                value={
                                                    assign.data.assignment_notes
                                                }
                                                onChange={(e) =>
                                                    assign.setData(
                                                        'assignment_notes',
                                                        e.target.value,
                                                    )
                                                }
                                                className={`${input} resize-none`}
                                                rows={3}
                                            />
                                        </Field>
                                        <button
                                            disabled={assign.processing}
                                            className="w-full rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50"
                                        >
                                            Assign asset
                                        </button>
                                    </form>
                                )}
                            {asset.active_assignment && (
                                <form
                                    onSubmit={submitReturn}
                                    className="mt-4 space-y-4 rounded-3xl border border-slate-200 p-5"
                                >
                                    <h3 className="flex items-center gap-2 font-black text-slate-950">
                                        <Undo2 size={19} />
                                        Record return
                                    </h3>
                                    <Field
                                        label="Return condition"
                                        error={
                                            returned.errors.condition_at_return
                                        }
                                    >
                                        <select
                                            value={
                                                returned.data
                                                    .condition_at_return
                                            }
                                            onChange={(e) =>
                                                returned.setData(
                                                    'condition_at_return',
                                                    e.target.value,
                                                )
                                            }
                                            className={input}
                                        >
                                            {conditions.map((value) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {sentence(value)}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field
                                        label="Next status"
                                        error={returned.errors.next_status}
                                    >
                                        <select
                                            value={returned.data.next_status}
                                            onChange={(e) =>
                                                returned.setData(
                                                    'next_status',
                                                    e.target.value,
                                                )
                                            }
                                            className={input}
                                        >
                                            {[
                                                'available',
                                                'maintenance',
                                                'retired',
                                                'lost',
                                            ].map((value) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {sentence(value)}
                                                </option>
                                            ))}
                                        </select>
                                    </Field>
                                    <Field
                                        label="Return notes"
                                        error={returned.errors.return_notes}
                                    >
                                        <textarea
                                            value={returned.data.return_notes}
                                            onChange={(e) =>
                                                returned.setData(
                                                    'return_notes',
                                                    e.target.value,
                                                )
                                            }
                                            className={`${input} resize-none`}
                                            rows={3}
                                        />
                                    </Field>
                                    <button
                                        disabled={returned.processing}
                                        className="w-full rounded-xl bg-slate-950 px-5 py-3 font-bold text-white disabled:opacity-50"
                                    >
                                        Record return
                                    </button>
                                </form>
                            )}
                            <button
                                onClick={() => setEdit(true)}
                                className="mt-4 w-full rounded-xl border border-slate-300 px-5 py-3 font-bold text-slate-700 hover:bg-slate-50"
                            >
                                Edit asset details
                            </button>
                            {asset.assignments.length === 0 ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        deletion.clearErrors();
                                        setConfirmDelete(true);
                                    }}
                                    className="mt-2 w-full rounded-xl border border-red-200 px-5 py-3 font-bold text-red-700 hover:bg-red-50"
                                >
                                    Delete asset
                                </button>
                            ) : (
                                <p className="mt-3 text-sm text-slate-500">
                                    Retire this asset to preserve its assignment
                                    history.
                                </p>
                            )}
                        </>
                    )}
                </aside>
            </div>
        </Modal>
    );
}

function Metric({
    icon: Icon,
    label,
    value,
    danger = false,
}: {
    icon: typeof Laptop;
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
function Empty() {
    return (
        <div className="grid min-h-80 place-items-center text-center">
            <div>
                <ClipboardCheck className="mx-auto text-red-200" size={50} />
                <h2 className="mt-4 text-xl font-black text-slate-900">
                    No assets found
                </h2>
                <p className="mt-2 text-slate-500">
                    Assigned equipment or registered inventory will appear here.
                </p>
            </div>
        </div>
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
                className={`max-h-[94vh] w-full overflow-y-auto rounded-[30px] bg-white shadow-2xl ${wide ? 'max-w-6xl' : 'max-w-3xl'}`}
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
function Footer({
    onClose,
    processing,
    label,
}: {
    onClose: () => void;
    processing: boolean;
    label: string;
}) {
    return (
        <footer className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
            <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-5 py-3 font-bold text-slate-600 hover:bg-slate-100"
            >
                Cancel
            </button>
            <button
                disabled={processing}
                className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50"
            >
                {processing ? 'Saving…' : label}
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

CompanyAssets.layout = {
    breadcrumbs: [{ title: 'Company Assets', href: '/assets' }],
};
