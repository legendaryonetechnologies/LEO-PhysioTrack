import { useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, FileText, Wallet, Receipt, Printer } from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { usePhysioStore } from '../store/usePhysioStore';
import { formatDisplayDate, formatInr, getPackageRemaining } from '../utils/domainRules';
import { exportClientProgressPdf } from '../utils/exportUtils';
import { Button, Card, EmptyState, StatusBadge } from '../components/ui/Primitives';

export function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clients, bookings, sessions, packages, invoices, therapists, settings } = usePhysioStore();

  const client = clients.find((c) => c.id === id);
  const therapistMap = useMemo(() => new Map(therapists.map((t) => [t.id, t.alias])), [therapists]);

  const clientBookings = useMemo(
    () => bookings.filter((b) => b.clientId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [bookings, id]
  );
  const clientSessions = useMemo(
    () => sessions.filter((s) => s.clientId === id).sort((a, b) => a.sessionDate.localeCompare(b.sessionDate)),
    [sessions, id]
  );
  const clientPackages = useMemo(() => packages.filter((p) => p.clientId === id), [packages, id]);
  const clientInvoices = useMemo(() => invoices.filter((i) => i.clientId === id), [invoices, id]);

  const chartData = useMemo(() => {
    return clientSessions
      .filter((s) => s.observedMetrics.length > 0)
      .map((s) => ({
        date: formatDisplayDate(s.sessionDate, 'dd MMM'),
        value: s.observedMetrics[0].value,
        label: s.observedMetrics[0].label,
        unit: s.observedMetrics[0].unit,
      }));
  }, [clientSessions]);

  if (!client) {
    return (
      <EmptyState
        icon={<FileText className="h-5 w-5" />}
        title="Client not found"
        description="The requested client profile does not exist."
        action={<Button onClick={() => navigate('/clients')}>Back to Clients</Button>}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link to="/clients">
            <Button variant="outline" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{client.alias}</h1>
              <StatusBadge status={client.status} />
            </div>
            <p className="text-xs text-slate-500">
              {client.refId} • {client.branch} • {client.referralLabel} • {client.contactValue}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => exportClientProgressPdf(client, clientSessions, settings)}>
            <Printer className="h-3.5 w-3.5" /> Export Progress PDF
          </Button>
          <Button variant="primary" size="sm" onClick={() => navigate(`/bookings?new=1&clientId=${client.id}`)}>
            <CalendarDays className="h-3.5 w-3.5" /> Book Session
          </Button>
        </div>
      </div>

      {/* Overview Card */}
      <Card className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div>
          <div className="text-slate-400 font-medium">Consent Status</div>
          <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">{client.consentRecord}</div>
          {client.consentRef && <div className="text-slate-500">{client.consentRef}</div>}
        </div>
        <div>
          <div className="text-slate-400 font-medium">Preferred Time</div>
          <div className="mt-1 font-semibold text-slate-800 dark:text-slate-200">{client.preferredTime}</div>
        </div>
        <div className="sm:col-span-2">
          <div className="text-slate-400 font-medium">Stated Concern Note (Demo Administrative)</div>
          <div className="mt-1 text-slate-700 dark:text-slate-300">{client.statedConcernNote}</div>
        </div>
      </Card>

      {/* Progress Timeline Chart + Packages */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Observed Metric Trend (Record-Only)
          </h2>
          <p className="text-xs text-slate-500 mb-3">
            Plots therapist-entered fictional values from Session Documentation. No automated interpretation.
          </p>
          {chartData.length < 2 ? (
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400 dark:border-slate-700">
              Add at least 2 session records with observed metrics to display trend line.
            </div>
          ) : (
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" name={chartData[0].label} stroke="#4a7c6f" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Wallet className="h-4 w-4 text-sage-600" /> Session Packages
            </h2>
            <Link to={`/packages?new=1&clientId=${client.id}`} className="text-xs font-medium text-brand-600 hover:underline">
              + New Pack
            </Link>
          </div>
          {clientPackages.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No packages linked to this client.</p>
          ) : (
            <div className="space-y-2.5">
              {clientPackages.map((p) => {
                const rem = getPackageRemaining(p);
                const pct = Math.round((p.usedSessions / Math.max(1, p.purchasedSessions)) * 100);
                return (
                  <Link
                    key={p.id}
                    to={`/packages/${p.id}`}
                    className="block rounded-lg border border-slate-200 p-3 hover:border-brand-300 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">{p.planName}</span>
                      <StatusBadge status={p.status} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>{p.refId}</span>
                      <span className="font-semibold text-sage-700 dark:text-sage-300">{rem} / {p.purchasedSessions} left</span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800">
                      <div className="h-1.5 rounded-full bg-sage-500" style={{ width: `${pct}%` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Linked Bookings & Invoices */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CalendarDays className="h-4 w-4 text-brand-600" /> Visits ({clientBookings.length})
          </h2>
          {clientBookings.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No bookings yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {clientBookings.map((b) => (
                <div key={b.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{b.refId} — {b.serviceNameSnapshot}</div>
                    <div className="text-[11px] text-slate-500">{formatDisplayDate(b.date)} {b.startTime} • {therapistMap.get(b.therapistId) ?? 'Therapist'}</div>
                  </div>
                  <StatusBadge status={b.visitStatus} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Receipt className="h-4 w-4 text-emerald-600" /> Invoices & Receipts ({clientInvoices.length})
          </h2>
          {clientInvoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No invoices yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {clientInvoices.map((inv) => (
                <div key={inv.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{inv.refId} — {inv.description}</div>
                    <div className="text-[11px] text-slate-500">
                      Net: {formatInr(inv.netChargeInr)} • Due: {formatInr(inv.balanceInr)}
                    </div>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
