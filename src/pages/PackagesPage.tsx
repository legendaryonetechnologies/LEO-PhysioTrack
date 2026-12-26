import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Wallet, Snowflake, Play, Eye } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import { packageSchema } from '../utils/validation';
import { formatDisplayDate, formatInr, getPackageRemaining, todayIsoDate } from '../utils/domainRules';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export function PackagesPage() {
  const { activeRole, packages, clients, settings, createPackage, toggleFreezePackage } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.packages;
  const [searchParams, setSearchParams] = useSearchParams();

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [autoInvoice, setAutoInvoice] = useState(true);
  const [formError, setFormError] = useState('');

  const activeClients = clients.filter((c) => c.status !== 'archived');
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const [form, setForm] = useState({
    clientId: activeClients[0]?.id ?? '',
    planName: '10-Session Mobility Wallet',
    purchasedSessions: 10,
    startDate: todayIsoDate(),
    endDate: format(addDays(new Date(), 60), 'yyyy-MM-dd'),
    renewalDate: format(addDays(new Date(), 50), 'yyyy-MM-dd'),
    feeInr: 6500,
    freezeNote: '',
  });

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.create) {
      const cid = searchParams.get('clientId');
      if (cid) setForm((f) => ({ ...f, clientId: cid }));
      setCreateOpen(true);
      setSearchParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filtered = useMemo(() => {
    return packages.filter((p) => (statusFilter === 'ALL' ? true : p.status === statusFilter));
  }, [packages, statusFilter]);

  const totalRemaining = useMemo(
    () => packages.filter((p) => p.status === 'active' || p.status === 'frozen').reduce((s, p) => s + getPackageRemaining(p), 0),
    [packages]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = packageSchema.safeParse({
      ...form,
      purchasedSessions: Number(form.purchasedSessions),
      feeInr: Number(form.feeInr),
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid package fields.');
      return;
    }
    const res = createPackage(parsed.data, autoInvoice);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to create package.');
      return;
    }
    toast.success('Package wallet created', `${res.data?.refId}${autoInvoice ? ' & demo invoice generated' : ''}.`);
    setCreateOpen(false);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Packages & Session Wallets"
        subtitle={`Prepaid session packs with immutable ledger tracking. ${totalRemaining} total active/frozen sessions remaining.`}
        actions={
          perms.create && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Enroll Package
            </Button>
          )
        }
      />

      <div className="flex flex-wrap gap-2">
        {['ALL', 'active', 'frozen', 'completed', 'expired'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1 text-xs font-semibold capitalize transition-colors ${
              statusFilter === st
                ? 'bg-brand-600 text-white'
                : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
            }`}
          >
            {st === 'ALL' ? `All (${packages.length})` : st}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-5 w-5" />}
          title="No packages found"
          description="Create a new session package wallet for a synthetic client."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const rem = getPackageRemaining(p);
            const pct = Math.round((p.usedSessions / Math.max(1, p.purchasedSessions)) * 100);
            const client = clientMap.get(p.clientId);
            return (
              <Card key={p.id} className="p-4 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] text-slate-400">{p.refId}</div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{p.planName}</h3>
                      <Link to={`/clients/${p.clientId}`} className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
                        {client?.alias ?? 'Client'}
                      </Link>
                    </div>
                    <StatusBadge status={p.status} />
                  </div>

                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="text-slate-500">Used {p.usedSessions} / {p.purchasedSessions}</span>
                      <span className="font-bold text-sage-700 dark:text-sage-300">{rem} remaining</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className={`h-2 rounded-full transition-all ${rem <= 1 ? 'bg-amber-500' : 'bg-sage-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                    <div>Fee: <strong className="text-slate-800 dark:text-slate-200">{formatInr(p.feeInr)}</strong></div>
                    <div>Valid: {formatDisplayDate(p.endDate, settings.dateFormat)}</div>
                    {p.renewalDate && <div>Renewal: {formatDisplayDate(p.renewalDate, settings.dateFormat)}</div>}
                  </div>
                  {p.freezeNote && (
                    <div className="mt-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                      Freeze note: {p.freezeNote}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <Link to={`/packages/${p.id}`}>
                    <Button size="sm" variant="outline">
                      <Eye className="h-3.5 w-3.5" /> View Ledger
                    </Button>
                  </Link>
                  {perms.freeze && (p.status === 'active' || p.status === 'frozen') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const freezing = p.status === 'active';
                        toggleFreezePackage(p.id, freezing, freezing ? 'Paused by staff demo action.' : undefined);
                        toast.info(freezing ? 'Package frozen' : 'Package unfrozen', p.refId);
                      }}
                    >
                      {p.status === 'active' ? (
                        <><Snowflake className="h-3.5 w-3.5 text-sky-600" /> Freeze</>
                      ) : (
                        <><Play className="h-3.5 w-3.5 text-emerald-600" /> Unfreeze</>
                      )}
                    </Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Package Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Enroll Session Package Wallet"
        subtitle="Creates initial purchase ledger entry and optionally generates a demo invoice."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" form="package-form">Create Package</Button>
          </>
        }
      >
        <form id="package-form" onSubmit={handleCreate} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              {formError}
            </div>
          )}
          <Field label="Client" required>
            <Select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}>
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>{c.alias} ({c.refId})</option>
              ))}
            </Select>
          </Field>
          <Field label="Plan Name" required>
            <Input value={form.planName} onChange={(e) => setForm({ ...form, planName: e.target.value })} />
          </Field>
          <Field label="Purchased Sessions" required>
            <Input type="number" min={1} max={100} value={form.purchasedSessions} onChange={(e) => setForm({ ...form, purchasedSessions: Number(e.target.value) })} />
          </Field>
          <Field label="Package Fee (INR)" required>
            <Input type="number" min={0} value={form.feeInr} onChange={(e) => setForm({ ...form, feeInr: Number(e.target.value) })} />
          </Field>
          <Field label="Start Date" required>
            <Input type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End Date" required>
            <Input type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
          <Field label="Suggested Renewal Date">
            <Input type="date" value={form.renewalDate} onChange={(e) => setForm({ ...form, renewalDate: e.target.value })} />
          </Field>
          <Field label="Billing">
            <label className="mt-2 flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
              <input type="checkbox" checked={autoInvoice} onChange={(e) => setAutoInvoice(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-600" />
              Auto-create issued demo invoice
            </label>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes (Optional)">
              <Textarea rows={2} value={form.freezeNote} onChange={(e) => setForm({ ...form, freezeNote: e.target.value })} />
            </Field>
          </div>
        </form>
      </Modal>
    </div>
  );
}
