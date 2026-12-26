import { useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Download, Archive, RotateCcw, Copy, Eye, Edit2, Users } from 'lucide-react';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import type { ClientRecord, ClientStatus } from '../types/domain';
import { clientSchema } from '../utils/validation';
import { formatDisplayDate, nextRefId } from '../utils/domainRules';
import { exportToCsv } from '../utils/exportUtils';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const EMPTY_FORM = {
  refId: '',
  alias: '',
  contactLabel: 'Mobile (Demo)',
  contactValue: '',
  referralLabel: 'Walk-in',
  statedConcernNote: '',
  consentRecord: 'Signed Demo Consent',
  consentRef: '',
  preferredTime: 'Morning (08:00-12:00)',
  branch: 'Adyar Main',
  status: 'active' as ClientStatus,
};

export function ClientsPage() {
  const {
    activeRole,
    clients,
    bookings,
    packages,
    settings,
    createClient,
    updateClient,
    archiveClient,
    restoreClient,
    duplicateClient,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.clients;
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [referralFilter, setReferralFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'alias' | 'refId'>('updatedAt');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ClientRecord | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [archiveTarget, setArchiveTarget] = useState<ClientRecord | null>(null);

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.create) {
      openCreate();
      setSearchParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      refId: nextRefId(settings.numberingPrefixes.client, clients.map((c) => c.refId)),
      contactLabel: settings.dictionaries.contactLabels[0] ?? 'Mobile (Demo)',
      referralLabel: settings.dictionaries.referralLabels[0] ?? 'Walk-in',
      branch: settings.branches[0] ?? 'Adyar Main',
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (c: ClientRecord) => {
    setEditing(c);
    setForm({
      refId: c.refId,
      alias: c.alias,
      contactLabel: c.contactLabel,
      contactValue: c.contactValue,
      referralLabel: c.referralLabel,
      statedConcernNote: c.statedConcernNote,
      consentRecord: c.consentRecord,
      consentRef: c.consentRef,
      preferredTime: c.preferredTime,
      branch: c.branch,
      status: c.status,
    });
    setErrors({});
    setModalOpen(true);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => {
        if (statusFilter === 'ALL' && c.status === 'archived') return false;
        if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
        if (referralFilter !== 'ALL' && c.referralLabel !== referralFilter) return false;
        if (q) {
          return (
            c.alias.toLowerCase().includes(q) ||
            c.refId.toLowerCase().includes(q) ||
            c.statedConcernNote.toLowerCase().includes(q) ||
            c.contactValue.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'alias') return a.alias.localeCompare(b.alias);
        if (sortBy === 'refId') return a.refId.localeCompare(b.refId);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [clients, search, statusFilter, referralFilter, sortBy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = clientSchema.safeParse(form);
    if (!parsed.success) {
      const nextErr: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        if (issue.path[0]) nextErr[String(issue.path[0])] = issue.message;
      }
      setErrors(nextErr);
      return;
    }
    const res = editing ? updateClient(editing.id, parsed.data) : createClient(parsed.data);
    if (!res.ok) {
      setErrors({ refId: res.error ?? 'Failed to save client.' });
      toast.error('Could not save client', res.error);
      return;
    }
    toast.success(editing ? 'Client updated' : 'Client registered', `${parsed.data.alias} saved locally.`);
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    exportToCsv(
      'LEO-PhysioTrack-Clients-DEMO',
      ['Ref ID', 'Fictional Alias', 'Contact Label', 'Contact (Demo)', 'Referral', 'Concern Note', 'Consent', 'Preferred Time', 'Branch', 'Status'],
      filtered.map((c) => [c.refId, c.alias, c.contactLabel, c.contactValue, c.referralLabel, c.statedConcernNote, c.consentRecord, c.preferredTime, c.branch, c.status])
    );
    toast.success('CSV exported', `${filtered.length} synthetic client records downloaded.`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Client & Referral Registry"
        subtitle="Synthetic fictional client profiles only. No real patient data, diagnosis, or clinical triage."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            {perms.create && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Register Client
              </Button>
            )}
          </>
        }
      />

      {/* Filters */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search alias, ref ID, concern note..."
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">Active & Pending</option>
            <option value="active">Active</option>
            <option value="pending_review">Pending Review</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </Select>
          <Select value={referralFilter} onChange={(e) => setReferralFilter(e.target.value)}>
            <option value="ALL">All Referrals</option>
            {settings.dictionaries.referralLabels.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </Select>
          <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'alias' | 'refId')}>
            <option value="updatedAt">Sort: Recently Updated</option>
            <option value="alias">Sort: Alias (A–Z)</option>
            <option value="refId">Sort: Reference ID</option>
          </Select>
        </div>
      </Card>

      {/* Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Users className="h-5 w-5" />}
              title="No matching clients"
              description="Adjust your search or register a new synthetic client profile."
              action={perms.create ? <Button size="sm" onClick={openCreate}>Register Client</Button> : undefined}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Fictional Alias</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Referral</th>
                  <th className="px-4 py-3">Stated Concern Note</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Linked</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((c) => {
                  const visitCount = bookings.filter((b) => b.clientId === c.id).length;
                  const pkgCount = packages.filter((p) => p.clientId === c.id).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{c.refId}</td>
                      <td className="px-4 py-3">
                        <Link to={`/clients/${c.id}`} className="font-semibold text-slate-900 hover:text-brand-600 dark:text-slate-100">
                          {c.alias}
                        </Link>
                        <div className="text-[11px] text-slate-400">{c.branch}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-700 dark:text-slate-300">{c.contactLabel}</div>
                        <div className="text-[11px] text-slate-400">{c.contactValue}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{c.referralLabel}</td>
                      <td className="px-4 py-3 max-w-[210px] truncate text-slate-600 dark:text-slate-400" title={c.statedConcernNote}>
                        {c.statedConcernNote}
                      </td>
                      <td className="px-4 py-3">
                        <span className={c.consentRecord === 'Signed Demo Consent' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                          {c.consentRecord}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {visitCount} visits • {pkgCount} packs
                      </td>
                      <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDisplayDate(c.updatedAt.slice(0, 10), settings.dateFormat)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <Link to={`/clients/${c.id}`} title="View client profile">
                            <Button variant="ghost" size="icon"><Eye className="h-3.5 w-3.5" /></Button>
                          </Link>
                          {perms.update && (
                            <Button variant="ghost" size="icon" title="Edit client" onClick={() => openEdit(c)}>
                              <Edit2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {perms.create && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Duplicate client"
                              onClick={() => {
                                const res = duplicateClient(c.id);
                                if (res.ok) toast.success('Duplicated', `Created ${res.data?.refId}.`);
                              }}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {perms.archive && c.status !== 'archived' && (
                            <Button variant="ghost" size="icon" title="Archive client" onClick={() => setArchiveTarget(c)}>
                              <Archive className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          )}
                          {perms.archive && c.status === 'archived' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Restore client"
                              onClick={() => {
                                restoreClient(c.id);
                                toast.success('Client restored', `${c.alias} is active again.`);
                              }}
                            >
                              <RotateCcw className="h-3.5 w-3.5 text-emerald-600" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Client — ${editing.refId}` : 'Register Fictional Client (Demo)'}
        subtitle="Use synthetic aliases only. Do not enter real patient or personal medical data."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" form="client-form">{editing ? 'Save Changes' : 'Create Client'}</Button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Reference ID" required error={errors.refId}>
            <Input value={form.refId} onChange={(e) => setForm({ ...form, refId: e.target.value })} />
          </Field>
          <Field label="Fictional Client Alias" required error={errors.alias}>
            <Input value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="e.g., Arjun Menon (Demo)" />
          </Field>
          <Field label="Contact Label" required>
            <Select value={form.contactLabel} onChange={(e) => setForm({ ...form, contactLabel: e.target.value })}>
              {settings.dictionaries.contactLabels.map((lbl) => (
                <option key={lbl} value={lbl}>{lbl}</option>
              ))}
            </Select>
          </Field>
          <Field label="Demo Contact Value" required error={errors.contactValue}>
            <Input value={form.contactValue} onChange={(e) => setForm({ ...form, contactValue: e.target.value })} placeholder="+91 90000 11299" />
          </Field>
          <Field label="Referral Label" required>
            <Select value={form.referralLabel} onChange={(e) => setForm({ ...form, referralLabel: e.target.value })}>
              {settings.dictionaries.referralLabels.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Preferred Time Slot" required>
            <Select value={form.preferredTime} onChange={(e) => setForm({ ...form, preferredTime: e.target.value })}>
              <option>Morning (08:00-12:00)</option>
              <option>Midday (12:00-15:00)</option>
              <option>Evening (15:00-20:00)</option>
              <option>Flexible</option>
            </Select>
          </Field>
          <Field label="Consent Record" required>
            <Select value={form.consentRecord} onChange={(e) => setForm({ ...form, consentRecord: e.target.value })}>
              <option>Signed Demo Consent</option>
              <option>Pending Form</option>
              <option>Renewal Due</option>
              <option>Withdrawn</option>
            </Select>
          </Field>
          <Field label="Consent Reference (Optional)">
            <Input value={form.consentRef} onChange={(e) => setForm({ ...form, consentRef: e.target.value })} placeholder="e.g., CON-2026-010" />
          </Field>
          <Field label="Branch" required>
            <Select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>
              {settings.branches.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </Select>
          </Field>
          <Field label="Status" required>
            <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ClientStatus })}>
              <option value="active">Active</option>
              <option value="pending_review">Pending Review</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Stated Concern Note (Administrative Only)" required error={errors.statedConcernNote}>
              <Textarea
                rows={3}
                value={form.statedConcernNote}
                onChange={(e) => setForm({ ...form, statedConcernNote: e.target.value })}
                placeholder="Brief fictional scheduling preference or intake note (no clinical diagnosis)."
              />
            </Field>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!archiveTarget}
        onClose={() => setArchiveTarget(null)}
        title="Archive Client Profile?"
        description={`"${archiveTarget?.alias}" will be hidden from active lists. Linked historical bookings, packages, and invoices remain preserved.`}
        confirmLabel="Archive"
        danger
        onConfirm={() => {
          if (archiveTarget) {
            archiveClient(archiveTarget.id);
            toast.success('Client archived', `${archiveTarget.refId} moved to archive.`);
          }
        }}
      />
    </div>
  );
}
