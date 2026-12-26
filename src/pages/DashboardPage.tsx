import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Users,
  Wallet,
  XCircle,
  BellRing,
  IndianRupee,
  Clock,
  CheckCircle2,
  Plus,
  ArrowRight,
  Activity,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import {
  formatDisplayDate,
  formatInr,
  getPackageRemaining,
  todayIsoDate,
} from '../utils/domainRules';
import { Button, Card, DemoDisclaimerBanner, StatusBadge } from '../components/ui/Primitives';

const PIE_COLORS = ['#2b7eb8', '#4a7c6f', '#0ea5e9', '#f59e0b', '#e11d48'];

export function DashboardPage() {
  const {
    activeRole,
    clients,
    therapists,
    bookings,
    sessions,
    packages,
    invoices,
    followUps,
    activities,
    settings,
    checkInBooking,
    completeBooking,
  } = usePhysioStore();
  const navigate = useNavigate();
  const [branchFilter, setBranchFilter] = useState('ALL');
  const perms = ROLES[activeRole].permissions;
  const today = todayIsoDate();

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const therapistMap = useMemo(() => new Map(therapists.map((t) => [t.id, t])), [therapists]);

  const filteredBookings = useMemo(
    () => (branchFilter === 'ALL' ? bookings : bookings.filter((b) => b.branch === branchFilter)),
    [bookings, branchFilter]
  );

  const metrics = useMemo(() => {
    const activeClients = clients.filter((c) => c.status !== 'archived' && (branchFilter === 'ALL' || c.branch === branchFilter)).length;
    const totalBooked = filteredBookings.length;
    const completed = filteredBookings.filter((b) => b.visitStatus === 'completed').length;
    const cancelledOrNoShow = filteredBookings.filter((b) => b.visitStatus === 'cancelled' || b.visitStatus === 'no_show').length;

    const activeTherapists = therapists.filter((t) => t.status === 'active' && (branchFilter === 'ALL' || t.branch === branchFilter));
    const totalCapacity = activeTherapists.reduce((sum, t) => sum + t.maxDailySessions, 0) * 5; // 5-day demo window
    const recentBooked = filteredBookings.filter((b) => b.visitStatus !== 'cancelled').length;
    const utilisationPct = totalCapacity > 0 ? Math.min(100, Math.round((recentBooked / totalCapacity) * 100)) : 0;

    const remainingPkgSessions = packages
      .filter((p) => p.status === 'active' || p.status === 'frozen')
      .reduce((sum, p) => sum + getPackageRemaining(p), 0);

    const openFollowUps = followUps.filter((f) => f.status === 'open').length;
    const collectionsInr = invoices
      .filter((i) => i.status !== 'voided' && i.status !== 'reversed')
      .reduce((sum, i) => sum + i.paidInr, 0);
    const outstandingInr = invoices
      .filter((i) => i.status !== 'voided' && i.status !== 'reversed')
      .reduce((sum, i) => sum + i.balanceInr, 0);

    return {
      activeClients,
      totalBooked,
      completed,
      cancelledOrNoShow,
      utilisationPct,
      remainingPkgSessions,
      openFollowUps,
      collectionsInr,
      outstandingInr,
    };
  }, [clients, filteredBookings, therapists, packages, followUps, invoices, branchFilter]);

  const todayQueue = useMemo(
    () =>
      filteredBookings
        .filter((b) => b.date === today)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [filteredBookings, today]
  );

  const therapistLoadChart = useMemo(() => {
    return therapists
      .filter((t) => t.status !== 'archived' && (branchFilter === 'ALL' || t.branch === branchFilter))
      .map((t) => ({
        name: t.alias.replace(' (Demo)', '').replace('PT ', ''),
        booked: filteredBookings.filter((b) => b.therapistId === t.id && b.visitStatus !== 'cancelled').length,
        completed: filteredBookings.filter((b) => b.therapistId === t.id && b.visitStatus === 'completed').length,
        capacity: t.maxDailySessions,
      }));
  }, [therapists, filteredBookings, branchFilter]);

  const statusChart = useMemo(() => {
    const counts = new Map<string, number>();
    for (const b of filteredBookings) {
      counts.set(b.visitStatus, (counts.get(b.visitStatus) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({
      name: name.replace(/_/g, ' '),
      raw: name,
      value,
    }));
  }, [filteredBookings]);

  const pendingReviews = useMemo(
    () => sessions.filter((s) => s.reviewStatus === 'submitted' || s.reviewStatus === 'revision_requested'),
    [sessions]
  );

  const lowPackages = useMemo(
    () => packages.filter((p) => p.status === 'active' && getPackageRemaining(p) <= 2),
    [packages]
  );

  return (
    <div className="space-y-5">
      <DemoDisclaimerBanner />

      {/* Header + Quick Actions */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Operations Dashboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {settings.centreName} • Live summary calculated from persisted demo records
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            aria-label="Filter dashboard by branch"
            className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="ALL">All Branches</option>
            {settings.branches.map((br) => (
              <option key={br} value={br}>{br}</option>
            ))}
          </select>
          {perms.clients.create && (
            <Button variant="outline" size="sm" onClick={() => navigate('/clients?new=1')}>
              <Plus className="h-3.5 w-3.5" /> New Client
            </Button>
          )}
          {perms.bookings.create && (
            <Button variant="primary" size="sm" onClick={() => navigate('/bookings?new=1')}>
              <CalendarDays className="h-3.5 w-3.5" /> Book Session
            </Button>
          )}
          {perms.sessions.create && (
            <Button variant="sage" size="sm" onClick={() => navigate('/sessions?new=1')}>
              <Activity className="h-3.5 w-3.5" /> Log Observation
            </Button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
        {[
          { label: 'Booked Visits', value: metrics.totalBooked, sub: `${metrics.completed} completed`, icon: CalendarDays, to: '/bookings', tone: 'text-brand-600 bg-brand-50 dark:bg-brand-950/60 dark:text-brand-300' },
          { label: 'Therapist Utilisation', value: `${metrics.utilisationPct}%`, sub: '5-day demo window', icon: Clock, to: '/therapists', tone: 'text-sage-600 bg-sage-50 dark:bg-sage-950/60 dark:text-sage-300' },
          { label: 'Remaining Pack Sessions', value: metrics.remainingPkgSessions, sub: `${packages.filter((p) => p.status === 'active').length} active wallets`, icon: Wallet, to: '/packages', tone: 'text-sky-600 bg-sky-50 dark:bg-sky-950/60 dark:text-sky-300' },
          { label: 'Cancellations / No-Show', value: metrics.cancelledOrNoShow, sub: 'Policy tracked', icon: XCircle, to: '/bookings?status=cancelled', tone: 'text-rose-600 bg-rose-50 dark:bg-rose-950/60 dark:text-rose-300' },
          { label: 'Open Follow-Ups', value: metrics.openFollowUps, sub: `${pendingReviews.length} notes to review`, icon: BellRing, to: '/billing?tab=followups', tone: 'text-amber-600 bg-amber-50 dark:bg-amber-950/60 dark:text-amber-300' },
          { label: 'Collections (Demo)', value: formatInr(metrics.collectionsInr), sub: `${formatInr(metrics.outstandingInr)} due`, icon: IndianRupee, to: '/billing', tone: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-300' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link key={kpi.label} to={kpi.to} className="group">
              <Card className="h-full p-4 transition-all hover:border-brand-300 hover:shadow-sm dark:hover:border-brand-700">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {kpi.label}
                  </span>
                  <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${kpi.tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {kpi.value}
                </div>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{kpi.sub}</span>
                  <ArrowRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100 text-brand-600" />
                </div>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Main operational workspace: Today's Queue + Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Today's Working Queue */}
        <Card className="xl:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Session Queue ({formatDisplayDate(today)})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Check in arriving clients or complete visits to redeem linked packages
              </p>
            </div>
            <Link to="/bookings" className="text-xs font-medium text-brand-600 hover:underline dark:text-brand-400">
              Full Calendar →
            </Link>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {todayQueue.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No sessions scheduled for today in this branch filter.
              </div>
            ) : (
              todayQueue.map((b) => {
                const client = clientMap.get(b.clientId);
                const therapist = therapistMap.get(b.therapistId);
                return (
                  <div key={b.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-14 shrink-0 rounded-lg bg-brand-50 py-1.5 text-center text-xs font-bold text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                        {b.startTime}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/clients/${b.clientId}`}
                            className="truncate text-sm font-semibold text-slate-900 hover:text-brand-600 dark:text-slate-100"
                          >
                            {client?.alias ?? 'Client'}
                          </Link>
                          <StatusBadge status={b.visitStatus} />
                        </div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {b.serviceNameSnapshot} • {therapist?.alias ?? 'Therapist'} • {b.durationMinutes}m
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {b.visitStatus === 'scheduled' && perms.bookings.checkIn && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const res = checkInBooking(b.id, 'present');
                            if (res.ok) toast.success('Checked in', `${b.refId} marked present.`);
                            else toast.error('Check-in failed', res.error);
                          }}
                        >
                          Check In
                        </Button>
                      )}
                      {(b.visitStatus === 'scheduled' || b.visitStatus === 'checked_in') && perms.bookings.complete && (
                        <Button
                          size="sm"
                          variant="sage"
                          onClick={() => {
                            const res = completeBooking(b.id);
                            if (res.ok) toast.success('Visit completed', `${b.refId} completed & wallet synced.`);
                            else toast.error('Cannot complete', res.error);
                          }}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Complete
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => navigate(`/bookings?selected=${b.id}`)}>
                        Details
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Status Breakdown Pie */}
        <Card className="xl:col-span-5 p-5">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Visit Status Breakdown
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Click a slice to inspect bookings</p>
            </div>
          </div>
          <div className="h-56">
            {statusChart.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">No bookings yet</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChart}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                    onClick={(_, index) => {
                      const target = statusChart[index];
                      if (target) navigate(`/bookings?status=${target.raw}`);
                    }}
                    className="cursor-pointer"
                  >
                    {statusChart.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            {statusChart.map((entry, idx) => (
              <button
                key={entry.raw}
                onClick={() => navigate(`/bookings?status=${entry.raw}`)}
                className="flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 dark:text-slate-300"
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }} />
                <span className="capitalize">{entry.name}</span>
                <span className="font-semibold">({entry.value})</span>
              </button>
            ))}
          </div>
        </Card>
      </div>

      {/* Bottom Grid: Therapist Load + Alerts + Activity */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="xl:col-span-5 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Therapist Session Load
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Booked vs completed sessions per therapist</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={therapistLoadChart} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="booked" name="Booked" fill="#2b7eb8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completed" name="Completed" fill="#4a7c6f" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Exceptions & Pending Approvals */}
        <Card className="xl:col-span-3 p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Attention Needed</h2>
          </div>
          <div className="space-y-2.5 text-xs">
            <Link to="/sessions?review=submitted" className="block rounded-lg border border-amber-200/80 bg-amber-50/70 p-2.5 hover:bg-amber-50 dark:border-amber-900/60 dark:bg-amber-950/30">
              <div className="font-semibold text-amber-900 dark:text-amber-200">
                {pendingReviews.length} Session Records Pending Review
              </div>
              <div className="mt-0.5 text-amber-700/90 dark:text-amber-300/80">
                Approve or request revisions on submitted observation logs.
              </div>
            </Link>
            <Link to="/packages" className="block rounded-lg border border-sky-200/80 bg-sky-50/70 p-2.5 hover:bg-sky-50 dark:border-sky-900/60 dark:bg-sky-950/30">
              <div className="font-semibold text-sky-900 dark:text-sky-200">
                {lowPackages.length} Wallets Low on Sessions (≤ 2)
              </div>
              <div className="mt-0.5 text-sky-700/90 dark:text-sky-300/80">
                Schedule renewal follow-ups before balances reach zero.
              </div>
            </Link>
            <Link to="/billing" className="block rounded-lg border border-rose-200/80 bg-rose-50/70 p-2.5 hover:bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/30">
              <div className="font-semibold text-rose-900 dark:text-rose-200">
                {invoices.filter((i) => i.status === 'overdue').length} Overdue Demo Invoices
              </div>
              <div className="mt-0.5 text-rose-700/90 dark:text-rose-300/80">
                Outstanding total: {formatInr(metrics.outstandingInr)}.
              </div>
            </Link>
            <Link to="/clients" className="block rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <Users className="h-3.5 w-3.5" /> {clients.filter((c) => c.consentRecord !== 'Signed Demo Consent' && c.status !== 'archived').length} Consent Forms Pending
              </div>
            </Link>
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="xl:col-span-4 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Activity</h2>
            <Link to="/settings?tab=audit" className="text-[11px] font-medium text-brand-600 hover:underline dark:text-brand-400">
              Full Audit Log
            </Link>
          </div>
          <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
            {activities.slice(0, 7).map((act) => (
              <div key={act.id} className="flex gap-2.5 text-xs">
                <div className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sage-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-slate-700 dark:text-slate-200 leading-snug">{act.summary}</p>
                  <p className="mt-0.5 text-[10px] text-slate-400">
                    {act.actor} • {act.module} • {formatDisplayDate(act.timestamp.slice(0, 10))}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
