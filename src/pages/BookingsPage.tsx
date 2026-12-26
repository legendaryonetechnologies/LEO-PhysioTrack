import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, CalendarDays, List, CheckCircle2, XCircle, AlertTriangle, Download, Clock } from 'lucide-react';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import type { BookingRecord, DeductionPolicy } from '../types/domain';
import { bookingSchema } from '../utils/validation';
import {
  formatDisplayDate,
  formatInr,
  getEndTime,
  getPackageRemaining,
  todayIsoDate,
} from '../utils/domainRules';
import { exportToCsv } from '../utils/exportUtils';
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

export function BookingsPage() {
  const {
    activeRole,
    clients,
    therapists,
    services,
    packages,
    bookings,
    settings,
    createBooking,
    checkInBooking,
    completeBooking,
    cancelBooking,
    markNoShowBooking,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.bookings;
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? 'ALL');
  const [therapistFilter, setTherapistFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelTarget, setCancelTarget] = useState<BookingRecord | null>(null);

  const activeClients = clients.filter((c) => c.status !== 'archived');
  const activeServices = services.filter((s) => s.status === 'active');
  const activeTherapists = therapists.filter((t) => t.status === 'active');

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const therapistMap = useMemo(() => new Map(therapists.map((t) => [t.id, t])), [therapists]);
  const packageMap = useMemo(() => new Map(packages.map((p) => [p.id, p])), [packages]);

  const [form, setForm] = useState({
    clientId: activeClients[0]?.id ?? '',
    serviceId: activeServices[0]?.id ?? '',
    therapistId: activeTherapists[0]?.id ?? '',
    packageId: '',
    date: todayIsoDate(),
    startTime: '11:00',
    durationMinutes: activeServices[0]?.durationMinutes ?? 45,
    deductionPolicy: 'deduct_on_complete' as DeductionPolicy,
    notes: '',
    branch: settings.branches[0] ?? 'Adyar Main',
  });
  const [formError, setFormError] = useState<string>('');

  useEffect(() => {
    if (searchParams.get('new') === '1' && perms.create) {
      const cid = searchParams.get('clientId');
      setForm((f) => ({
        ...f,
        clientId: cid || activeClients[0]?.id || '',
        serviceId: activeServices[0]?.id || '',
        therapistId: activeTherapists[0]?.id || '',
        durationMinutes: activeServices[0]?.durationMinutes ?? 45,
        date: todayIsoDate(),
        packageId: '',
      }));
      setFormError('');
      setCreateOpen(true);
      setSearchParams({});
    }
    const sel = searchParams.get('selected');
    if (sel) {
      const match = bookings.find((b) => b.id === sel);
      if (match) setSelectedBooking(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const eligiblePackagesForClient = useMemo(
    () => packages.filter((p) => p.clientId === form.clientId && p.status === 'active' && getPackageRemaining(p) > 0),
    [packages, form.clientId]
  );

  const filtered = useMemo(() => {
    return bookings
      .filter((b) => {
        if (dateFilter && b.date !== dateFilter) return false;
        if (statusFilter !== 'ALL' && b.visitStatus !== statusFilter) return false;
        if (therapistFilter !== 'ALL' && b.therapistId !== therapistFilter) return false;
        return true;
      })
      .sort((a, b) => `${b.date} ${b.startTime}`.localeCompare(`${a.date} ${a.startTime}`));
  }, [bookings, dateFilter, statusFilter, therapistFilter]);

  const calendarDate = dateFilter || todayIsoDate();
  const calendarBookings = useMemo(
    () =>
      bookings
        .filter((b) => b.date === calendarDate && (therapistFilter === 'ALL' || b.therapistId === therapistFilter))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [bookings, calendarDate, therapistFilter]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const parsed = bookingSchema.safeParse({
      ...form,
      durationMinutes: Number(form.durationMinutes),
      packageId: form.packageId || undefined,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Check booking fields.');
      return;
    }
    const res = createBooking(parsed.data);
    if (!res.ok) {
      setFormError(res.error ?? 'Booking could not be created.');
      toast.error('Booking blocked', res.error);
      return;
    }
    toast.success('Session booked', `${res.data?.refId} scheduled without overlaps.`);
    setCreateOpen(false);
  };

  const handleExport = () => {
    exportToCsv(
      'LEO-PhysioTrack-Bookings-DEMO',
      ['Ref ID', 'Date', 'Start', 'Duration (m)', 'Client', 'Service', 'Therapist', 'Package', 'Attendance', 'Status', 'Branch'],
      filtered.map((b) => [
        b.refId,
        b.date,
        b.startTime,
        b.durationMinutes,
        clientMap.get(b.clientId)?.alias ?? b.clientId,
        b.serviceNameSnapshot,
        therapistMap.get(b.therapistId)?.alias ?? b.therapistId,
        b.packageId ? packageMap.get(b.packageId)?.refId ?? '' : '',
        b.attendance,
        b.visitStatus,
        b.branch,
      ])
    );
    toast.success('Bookings exported', `${filtered.length} rows downloaded.`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Bookings & Check-In"
        subtitle="Prevents overlapping therapist/client slots. Tracks check-in, late arrival, no-show, cancellations, and atomic package deductions."
        actions={
          <>
            <div className="flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              <button
                onClick={() => setViewMode('list')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'list' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <List className="h-3.5 w-3.5" /> List
              </button>
              <button
                onClick={() => setViewMode('calendar')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${viewMode === 'calendar' ? 'bg-brand-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
              >
                <CalendarDays className="h-3.5 w-3.5" /> Day Board
              </button>
            </div>
            <Button variant="outline" size="sm" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {perms.create && (
              <Button size="sm" onClick={() => { setFormError(''); setCreateOpen(true); }}>
                <Plus className="h-3.5 w-3.5" /> New Booking
              </Button>
            )}
          </>
        }
      />

      {/* Filters */}
      <Card className="p-3.5">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          <Input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} aria-label="Filter by date" />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Visit Statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="checked_in">Checked In</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="no_show">No-Show</option>
          </Select>
          <Select value={therapistFilter} onChange={(e) => setTherapistFilter(e.target.value)}>
            <option value="ALL">All Therapists</option>
            {therapists.map((t) => (
              <option key={t.id} value={t.id}>{t.alias}</option>
            ))}
          </Select>
          <Button variant="outline" onClick={() => { setDateFilter(''); setStatusFilter('ALL'); setTherapistFilter('ALL'); }}>
            Clear Filters
          </Button>
        </div>
      </Card>

      {viewMode === 'calendar' ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              Schedule Board — {formatDisplayDate(calendarDate, settings.dateFormat)}
            </h2>
            <span className="text-xs text-slate-500">{calendarBookings.length} booked slot(s)</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            {activeTherapists
              .filter((t) => therapistFilter === 'ALL' || t.id === therapistFilter)
              .map((t) => {
                const slots = calendarBookings.filter((b) => b.therapistId === t.id);
                return (
                  <Card key={t.id} className="p-3.5 space-y-2.5">
                    <div className="border-b border-slate-100 pb-2 dark:border-slate-800">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{t.alias}</div>
                      <div className="text-[11px] text-slate-500">
                        {t.shiftStart}–{t.shiftEnd} • {slots.length}/{t.maxDailySessions} slots
                      </div>
                    </div>
                    {slots.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-200 py-6 text-center text-[11px] text-slate-400 dark:border-slate-800">
                        Open schedule
                      </div>
                    ) : (
                      slots.map((b) => (
                        <button
                          key={b.id}
                          onClick={() => setSelectedBooking(b)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-left hover:border-brand-400 dark:border-slate-700 dark:bg-slate-800/50"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-bold text-brand-700 dark:text-brand-300">
                              {b.startTime}–{getEndTime(b.startTime, b.durationMinutes)}
                            </span>
                            <StatusBadge status={b.visitStatus} />
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {clientMap.get(b.clientId)?.alias ?? 'Client'}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{b.serviceNameSnapshot}</div>
                        </button>
                      ))
                    )}
                  </Card>
                );
              })}
          </div>
        </div>
      ) : (
        <Card className="overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<CalendarDays className="h-5 w-5" />}
                title="No bookings match your filters"
                description="Clear filters or schedule a new available session."
                action={perms.create ? <Button size="sm" onClick={() => setCreateOpen(true)}>New Booking</Button> : undefined}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <tr>
                    <th className="px-4 py-3">Ref ID</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Service</th>
                    <th className="px-4 py-3">Therapist</th>
                    <th className="px-4 py-3">Date & Time</th>
                    <th className="px-4 py-3">Package</th>
                    <th className="px-4 py-3">Attendance</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filtered.map((b) => {
                    const pkg = b.packageId ? packageMap.get(b.packageId) : undefined;
                    return (
                      <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-500">
                          <button className="hover:text-brand-600 hover:underline" onClick={() => setSelectedBooking(b)}>
                            {b.refId}
                          </button>
                        </td>
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                          {clientMap.get(b.clientId)?.alias ?? 'Client'}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {b.serviceNameSnapshot}
                          <div className="text-[11px] text-slate-400">{b.durationMinutes}m • {formatInr(b.servicePriceSnapshot)}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                          {therapistMap.get(b.therapistId)?.alias ?? 'Therapist'}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-medium text-slate-800 dark:text-slate-200">{formatDisplayDate(b.date, settings.dateFormat)}</div>
                          <div className="text-[11px] text-slate-400">{b.startTime}–{getEndTime(b.startTime, b.durationMinutes)}</div>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {pkg ? (
                            <span className="text-[11px] font-medium text-sage-700 dark:text-sage-300">
                              {pkg.refId} {b.packageDeducted ? '(Deducted)' : ''}
                            </span>
                          ) : (
                            <span className="text-slate-400">Direct</span>
                          )}
                        </td>
                        <td className="px-4 py-3"><StatusBadge status={b.attendance} /></td>
                        <td className="px-4 py-3"><StatusBadge status={b.visitStatus} /></td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {b.visitStatus === 'scheduled' && perms.checkIn && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const res = checkInBooking(b.id, 'present');
                                  if (res.ok) toast.success('Checked in', `${b.refId} marked present.`);
                                  else toast.error('Check-in error', res.error);
                                }}
                              >
                                Check In
                              </Button>
                            )}
                            {(b.visitStatus === 'scheduled' || b.visitStatus === 'checked_in') && perms.complete && (
                              <Button
                                size="sm"
                                variant="sage"
                                onClick={() => {
                                  const res = completeBooking(b.id);
                                  if (res.ok) toast.success('Completed', `${b.refId} completed & wallet updated.`);
                                  else toast.error('Cannot complete', res.error);
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" onClick={() => setSelectedBooking(b)}>
                              View
                            </Button>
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
      )}

      {/* Create Booking Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Schedule New Session"
        subtitle="Overlap detection automatically blocks double-booking for therapists and clients."
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" form="booking-form">Confirm Booking</Button>
          </>
        }
      >
        <form id="booking-form" onSubmit={handleCreate} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {formError && (
            <div className="sm:col-span-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
          <Field label="Client" required>
            <Select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value, packageId: '' })}>
              <option value="">Select client...</option>
              {activeClients.map((c) => (
                <option key={c.id} value={c.id}>{c.alias} ({c.refId})</option>
              ))}
            </Select>
          </Field>
          <Field label="Service" required>
            <Select
              value={form.serviceId}
              onChange={(e) => {
                const sv = activeServices.find((x) => x.id === e.target.value);
                setForm({ ...form, serviceId: e.target.value, durationMinutes: sv?.durationMinutes ?? 45 });
              }}
            >
              {activeServices.map((sv) => (
                <option key={sv.id} value={sv.id}>{sv.name} ({sv.durationMinutes}m • {formatInr(sv.priceInr)})</option>
              ))}
            </Select>
          </Field>
          <Field label="Therapist" required>
            <Select value={form.therapistId} onChange={(e) => setForm({ ...form, therapistId: e.target.value })}>
              {activeTherapists.map((t) => (
                <option key={t.id} value={t.id}>{t.alias} ({t.shift})</option>
              ))}
            </Select>
          </Field>
          <Field label="Package Reference (Optional)">
            <Select value={form.packageId} onChange={(e) => setForm({ ...form, packageId: e.target.value })}>
              <option value="">Direct / Pay-per-session</option>
              {eligiblePackagesForClient.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.refId} — {p.planName} ({getPackageRemaining(p)} left)
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </Field>
          <Field label="Start Time" required>
            <Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          </Field>
          <Field label="Duration (Minutes)" required>
            <Input type="number" min={15} max={180} value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })} />
          </Field>
          <Field label="Deduction Policy" required>
            <Select value={form.deductionPolicy} onChange={(e) => setForm({ ...form, deductionPolicy: e.target.value as DeductionPolicy })}>
              <option value="deduct_on_complete">Deduct on complete</option>
              <option value="late_deduct">Late arrival deducts</option>
              <option value="no_show_deduct">No-show deducts</option>
              <option value="waived">Waived (no deduction)</option>
            </Select>
          </Field>
          <Field label="Branch" required>
            <Select value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>
              {settings.branches.map((br) => (
                <option key={br} value={br}>{br}</option>
              ))}
            </Select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="Scheduling Notes">
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional desk note..." />
            </Field>
          </div>
        </form>
      </Modal>

      {/* Detail Modal */}
      {selectedBooking && (
        <Modal
          open={!!selectedBooking}
          onClose={() => setSelectedBooking(null)}
          title={`Booking ${selectedBooking.refId}`}
          subtitle={`${formatDisplayDate(selectedBooking.date)} at ${selectedBooking.startTime} • ${selectedBooking.branch}`}
          footer={
            <div className="flex flex-wrap w-full items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {selectedBooking.visitStatus === 'scheduled' && perms.checkIn && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => { checkInBooking(selectedBooking.id, 'present'); toast.success('Marked Present'); setSelectedBooking(null); }}>
                      Check In
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => { checkInBooking(selectedBooking.id, 'late'); toast.warning('Marked Late'); setSelectedBooking(null); }}>
                      <Clock className="h-3.5 w-3.5" /> Late Check-In
                    </Button>
                  </>
                )}
                {(selectedBooking.visitStatus === 'scheduled' || selectedBooking.visitStatus === 'checked_in') && perms.cancel && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => { markNoShowBooking(selectedBooking.id); toast.warning('Marked No-Show'); setSelectedBooking(null); }}>
                      No-Show
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => { setCancelTarget(selectedBooking); setCancelReason(''); setSelectedBooking(null); }}>
                      <XCircle className="h-3.5 w-3.5" /> Cancel
                    </Button>
                  </>
                )}
              </div>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigate(`/sessions?new=1&bookingId=${selectedBooking.id}`);
                    setSelectedBooking(null);
                  }}
                >
                  Log Observation
                </Button>
                {(selectedBooking.visitStatus === 'scheduled' || selectedBooking.visitStatus === 'checked_in') && perms.complete && (
                  <Button
                    size="sm"
                    variant="sage"
                    onClick={() => {
                      const res = completeBooking(selectedBooking.id);
                      if (res.ok) toast.success('Visit completed', 'Package ledger updated if linked.');
                      else toast.error('Cannot complete', res.error);
                      setSelectedBooking(null);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Complete Visit
                  </Button>
                )}
              </div>
            </div>
          }
        >
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <div className="text-slate-400">Client</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">{clientMap.get(selectedBooking.clientId)?.alias}</div>
            </div>
            <div>
              <div className="text-slate-400">Therapist</div>
              <div className="font-semibold text-slate-900 dark:text-slate-100">{therapistMap.get(selectedBooking.therapistId)?.alias}</div>
            </div>
            <div>
              <div className="text-slate-400">Service Snapshot</div>
              <div className="font-semibold">{selectedBooking.serviceNameSnapshot} ({formatInr(selectedBooking.servicePriceSnapshot)})</div>
            </div>
            <div>
              <div className="text-slate-400">Status / Attendance</div>
              <div className="flex gap-1.5 mt-0.5"><StatusBadge status={selectedBooking.visitStatus} /><StatusBadge status={selectedBooking.attendance} /></div>
            </div>
            <div>
              <div className="text-slate-400">Deduction Policy</div>
              <div className="font-medium capitalize">{selectedBooking.deductionPolicy.replace(/_/g, ' ')}</div>
            </div>
            <div>
              <div className="text-slate-400">Package Deducted</div>
              <div className="font-semibold">{selectedBooking.packageDeducted ? 'Yes (1 session)' : 'No'}</div>
            </div>
            {selectedBooking.cancelledReason && (
              <div className="col-span-2 rounded-lg bg-rose-50 p-2.5 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                <strong>Cancel Reason:</strong> {selectedBooking.cancelledReason}
              </div>
            )}
            <div className="col-span-2">
              <div className="text-slate-400">Notes</div>
              <div className="mt-0.5 text-slate-700 dark:text-slate-300">{selectedBooking.notes || '—'}</div>
            </div>
          </div>
        </Modal>
      )}

      {/* Cancel Reason Modal */}
      <Modal
        open={!!cancelTarget}
        onClose={() => setCancelTarget(null)}
        title={`Cancel ${cancelTarget?.refId ?? ''}`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Back</Button>
            <Button
              variant="danger"
              onClick={() => {
                if (!cancelReason.trim()) {
                  toast.error('Reason required', 'Please enter a cancellation note.');
                  return;
                }
                if (cancelTarget) {
                  cancelBooking(cancelTarget.id, cancelReason.trim());
                  toast.success('Booking cancelled', cancelTarget.refId);
                }
                setCancelTarget(null);
              }}
            >
              Confirm Cancel
            </Button>
          </>
        }
      >
        <Field label="Cancellation Reason" required>
          <Textarea rows={3} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="e.g., Client requested reschedule..." />
        </Field>
      </Modal>
    </div>
  );
}
