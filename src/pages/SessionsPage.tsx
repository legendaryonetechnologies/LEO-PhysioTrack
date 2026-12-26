import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, FileText, CheckCircle2, MessageSquareWarning, Trash2 } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import type { NarrativeProgress, ObservedMetric, SessionDocRecord } from '../types/domain';
import { formatDisplayDate } from '../utils/domainRules';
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

export function SessionsPage() {
  const {
    activeRole,
    sessions,
    bookings,
    clients,
    therapists,
    settings,
    createSessionDoc,
    reviewSessionDoc,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.sessions;
  const [searchParams, setSearchParams] = useSearchParams();

  const [reviewFilter, setReviewFilter] = useState(searchParams.get('review') ?? 'ALL');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [selected, setSelected] = useState<SessionDocRecord | null>(null);
  const [reviewComment, setReviewComment] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const therapistMap = useMemo(() => new Map(therapists.map((t) => [t.id, t])), [therapists]);
  const bookingMap = useMemo(() => new Map(bookings.map((b) => [b.id, b])), [bookings]);

  const [form, setForm] = useState({
    bookingId: bookings[0]?.id ?? '',
    notes: '',
    primaryUnit: settings.dictionaries.metricUnits[0] ?? 'Degrees (ROM)',
    narrativeProgress: 'steady' as NarrativeProgress,
    nextReviewDate: '',
    reviewerId: therapists[0]?.id ?? '',
    observedMetrics: [{ label: 'Range Reading (Demo)', value: 120, unit: 'Degrees (ROM)', targetRef: 145 }] as ObservedMetric[],
  });

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.create) {
      const bid = searchParams.get('bookingId');
      setForm((f) => ({
        ...f,
        bookingId: bid || bookings[0]?.id || '',
        notes: '',
      }));
      setCreateOpen(true);
      setSearchParams({});
    }
    const sel = searchParams.get('selected');
    if (sel) {
      const found = sessions.find((s) => s.id === sel);
      if (found) setSelected(found);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filtered = useMemo(() => {
    return sessions
      .filter((s) => {
        if (reviewFilter !== 'ALL' && s.reviewStatus !== reviewFilter) return false;
        if (clientFilter !== 'ALL' && s.clientId !== clientFilter) return false;
        return true;
      })
      .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
  }, [sessions, reviewFilter, clientFilter]);

  const timelineChartData = useMemo(() => {
    const targetClient = clientFilter !== 'ALL' ? clientFilter : filtered[0]?.clientId;
    if (!targetClient) return [];
    return sessions
      .filter((s) => s.clientId === targetClient && s.observedMetrics.length > 0)
      .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate))
      .map((s) => ({
        date: formatDisplayDate(s.sessionDate, 'dd MMM'),
        value: s.observedMetrics[0].value,
        metric: s.observedMetrics[0].label,
      }));
  }, [sessions, clientFilter, filtered]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const booking = bookingMap.get(form.bookingId);
    if (!booking) {
      toast.error('Select a visit', 'Choose a linked booking before saving.');
      return;
    }
    if (form.notes.trim().length < 5) {
      toast.error('Notes required', 'Enter fictional observation notes (at least 5 characters).');
      return;
    }
    const res = createSessionDoc({
      bookingId: booking.id,
      clientId: booking.clientId,
      therapistId: booking.therapistId,
      sessionDate: booking.date,
      notes: form.notes.trim(),
      observedMetrics: form.observedMetrics.filter((m) => m.label.trim()),
      primaryUnit: form.primaryUnit,
      narrativeProgress: form.narrativeProgress,
      nextReviewDate: form.nextReviewDate || undefined,
      reviewerId: form.reviewerId || undefined,
      reviewStatus: 'submitted',
    });
    if (res.ok) {
      toast.success('Observation logged', `${res.data?.refId} submitted for review.`);
      setCreateOpen(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Session Documentation"
        subtitle="Record-only fictional observation notes and entered metrics. No clinical diagnosis, exercise prescription, or automated medical advice."
        actions={
          perms.create && (
            <Button size="sm" variant="sage" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New Observation Log
            </Button>
          )
        }
      />

      {/* Filter + Chart Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-4 p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">Filter Timeline</div>
          <Field label="Client Profile">
            <Select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="ALL">All Clients</option>
              {clients.filter((c) => c.status !== 'archived').map((c) => (
                <option key={c.id} value={c.id}>{c.alias}</option>
              ))}
            </Select>
          </Field>
          <Field label="Review Status">
            <Select value={reviewFilter} onChange={(e) => setReviewFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="submitted">Submitted</option>
              <option value="approved">Approved</option>
              <option value="revision_requested">Revision Requested</option>
            </Select>
          </Field>
          <div className="rounded-lg bg-sage-50/80 p-2.5 text-[11px] text-sage-800 dark:bg-sage-950/40 dark:text-sage-300">
            All metrics are entered manually as synthetic demo figures for administrative record review.
          </div>
        </Card>

        <Card className="xl:col-span-8 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Entered Metric Timeline</h2>
              <p className="text-xs text-slate-500">
                {clientFilter !== 'ALL' ? clientMap.get(clientFilter)?.alias : 'Most recent client in filtered list'}
              </p>
            </div>
          </div>
          {timelineChartData.length === 0 ? (
            <div className="flex h-44 items-center justify-center text-xs text-slate-400">No metrics logged yet</div>
          ) : (
            <div className="h-44">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={timelineChartData} margin={{ top: 6, right: 16, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" name={timelineChartData[0]?.metric ?? 'Metric'} stroke="#2b7eb8" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      {/* Progress Record Table */}
      <Card className="overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="No session records found"
              description="Create a fictional observation record linked to a visit."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                <tr>
                  <th className="px-4 py-3">Ref ID</th>
                  <th className="px-4 py-3">Visit</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Observed Metrics</th>
                  <th className="px-4 py-3">Narrative</th>
                  <th className="px-4 py-3">Next Review</th>
                  <th className="px-4 py-3">Review Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-[11px] text-slate-500">{s.refId}</td>
                    <td className="px-4 py-3 font-mono text-[11px]">{bookingMap.get(s.bookingId)?.refId ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{clientMap.get(s.clientId)?.alias}</div>
                      <div className="text-[11px] text-slate-400">{formatDisplayDate(s.sessionDate, settings.dateFormat)}</div>
                    </td>
                    <td className="px-4 py-3">
                      {s.observedMetrics.map((m, idx) => (
                        <div key={idx} className="text-[11px] text-slate-700 dark:text-slate-300">
                          <span className="font-medium">{m.label}:</span> {m.value} {m.unit}
                        </div>
                      ))}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={s.narrativeProgress} /></td>
                    <td className="px-4 py-3 text-slate-500">{formatDisplayDate(s.nextReviewDate, settings.dateFormat)}</td>
                    <td className="px-4 py-3"><StatusBadge status={s.reviewStatus} /></td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => { setSelected(s); setReviewComment(''); }}>
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create Session Doc Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Log Fictional Session Observation"
        subtitle="Administrative demo record only — no clinical advice or diagnosis."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" form="session-doc-form" variant="sage">Submit Record</Button>
          </>
        }
      >
        <form id="session-doc-form" onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Linked Visit (Booking)" required>
              <Select value={form.bookingId} onChange={(e) => setForm({ ...form, bookingId: e.target.value })}>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.refId} — {clientMap.get(b.clientId)?.alias} ({b.date})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Narrative Progress Label" required>
              <Select value={form.narrativeProgress} onChange={(e) => setForm({ ...form, narrativeProgress: e.target.value as NarrativeProgress })}>
                <option value="initial_entry">Initial Entry</option>
                <option value="steady">Steady</option>
                <option value="improved">Improved</option>
                <option value="needs_review">Needs Review</option>
              </Select>
            </Field>
            <Field label="Primary Unit" required>
              <Select value={form.primaryUnit} onChange={(e) => setForm({ ...form, primaryUnit: e.target.value })}>
                {settings.dictionaries.metricUnits.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </Select>
            </Field>
            <Field label="Next Review Date">
              <Input type="date" value={form.nextReviewDate} onChange={(e) => setForm({ ...form, nextReviewDate: e.target.value })} />
            </Field>
          </div>
          <Field label="Therapist-Entered Fictional Session Notes" required>
            <Textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Enter synthetic administrative observation text..."
            />
          </Field>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Observed Metrics (Manual Demo Entries)</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setForm({
                    ...form,
                    observedMetrics: [...form.observedMetrics, { label: '', value: 0, unit: form.primaryUnit }],
                  })
                }
              >
                + Add Metric
              </Button>
            </div>
            {form.observedMetrics.map((m, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <div className="col-span-5">
                  <Input
                    placeholder="Metric label"
                    value={m.label}
                    onChange={(e) => {
                      const next = [...form.observedMetrics];
                      next[idx] = { ...next[idx], label: e.target.value };
                      setForm({ ...form, observedMetrics: next });
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Input
                    type="number"
                    placeholder="Value"
                    value={m.value}
                    onChange={(e) => {
                      const next = [...form.observedMetrics];
                      next[idx] = { ...next[idx], value: Number(e.target.value) };
                      setForm({ ...form, observedMetrics: next });
                    }}
                  />
                </div>
                <div className="col-span-3">
                  <Select
                    value={m.unit}
                    onChange={(e) => {
                      const next = [...form.observedMetrics];
                      next[idx] = { ...next[idx], unit: e.target.value };
                      setForm({ ...form, observedMetrics: next });
                    }}
                  >
                    {settings.dictionaries.metricUnits.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </Select>
                </div>
                <div className="col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, observedMetrics: form.observedMetrics.filter((_, i) => i !== idx) })}
                    className="text-slate-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </form>
      </Modal>

      {/* Inspect / Review Modal */}
      {selected && (
        <Modal
          open={!!selected}
          onClose={() => setSelected(null)}
          title={`Session Record ${selected.refId}`}
          subtitle={`${clientMap.get(selected.clientId)?.alias} • ${formatDisplayDate(selected.sessionDate)} • ${therapistMap.get(selected.therapistId)?.alias}`}
          footer={
            perms.approve ? (
              <div className="flex flex-wrap gap-2 w-full justify-end">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    reviewSessionDoc(selected.id, 'revision_requested', reviewComment || 'Please update observation details.');
                    toast.warning('Revision requested', selected.refId);
                    setSelected(null);
                  }}
                >
                  <MessageSquareWarning className="h-3.5 w-3.5" /> Request Revision
                </Button>
                <Button
                  size="sm"
                  variant="sage"
                  onClick={() => {
                    reviewSessionDoc(selected.id, 'approved', reviewComment || 'Approved in demo review.');
                    toast.success('Record approved', selected.refId);
                    setSelected(null);
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Approve Record
                </Button>
              </div>
            ) : (
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
            )
          }
        >
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <StatusBadge status={selected.reviewStatus} />
              <StatusBadge status={selected.narrativeProgress} />
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-slate-700 dark:bg-slate-950/60 dark:text-slate-300 leading-relaxed">
              {selected.notes}
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Entered Metrics</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {selected.observedMetrics.map((m, i) => (
                  <div key={i} className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-700">
                    <div className="text-slate-500">{m.label}</div>
                    <div className="text-base font-bold text-slate-900 dark:text-slate-100">
                      {m.value} <span className="text-xs font-normal text-slate-500">{m.unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {perms.approve && (
              <Field label="Reviewer Comment (Optional)">
                <Input value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="Add review note..." />
              </Field>
            )}
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Revision History ({selected.revisions.length})</div>
              <div className="space-y-1.5">
                {selected.revisions.map((r, i) => (
                  <div key={i} className="rounded border border-slate-100 px-2.5 py-1.5 text-[11px] dark:border-slate-800">
                    <span className="font-medium text-slate-700 dark:text-slate-200">{r.summary}</span>
                    <span className="text-slate-400"> • {r.author} • {formatDisplayDate(r.timestamp.slice(0, 10))}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
