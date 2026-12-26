import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import { formatDisplayDate, formatInr, getPackageRemaining } from '../utils/domainRules';
import { exportTablePdf, exportToCsv, exportToExcel } from '../utils/exportUtils';
import { Button, Card, Input, PageHeader, Select, StatusBadge } from '../components/ui/Primitives';

export function ReportsPage() {
  const { activeRole, bookings, therapists, packages, invoices, clients, settings } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.reports;

  const [reportType, setReportType] = useState<'attendance' | 'utilisation' | 'packages' | 'financial'>('attendance');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c.alias])), [clients]);
  const therapistMap = useMemo(() => new Map(therapists.map((t) => [t.id, t.alias])), [therapists]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (branchFilter !== 'ALL' && b.branch !== branchFilter) return false;
      if (dateFrom && b.date < dateFrom) return false;
      if (dateTo && b.date > dateTo) return false;
      return true;
    });
  }, [bookings, branchFilter, dateFrom, dateTo]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((i) => {
      if (i.status === 'voided' || i.status === 'reversed') return false;
      if (dateFrom && i.issueDate < dateFrom) return false;
      if (dateTo && i.issueDate > dateTo) return false;
      return true;
    });
  }, [invoices, dateFrom, dateTo]);

  const dataset = useMemo(() => {
    if (reportType === 'attendance') {
      const headers = ['Ref ID', 'Date', 'Time', 'Client', 'Therapist', 'Service', 'Attendance', 'Status', 'Branch'];
      const rows = filteredBookings.map((b) => [
        b.refId,
        b.date,
        b.startTime,
        clientMap.get(b.clientId) ?? '',
        therapistMap.get(b.therapistId) ?? '',
        b.serviceNameSnapshot,
        b.attendance,
        b.visitStatus,
        b.branch,
      ]);
      const chart = ['completed', 'scheduled', 'checked_in', 'cancelled', 'no_show'].map((st) => ({
        name: st.replace(/_/g, ' '),
        value: filteredBookings.filter((b) => b.visitStatus === st).length,
      }));
      return {
        title: 'Attendance & Visit Status Report',
        headers,
        rows,
        chart,
        totals: [
          { label: 'Total Visits', value: String(filteredBookings.length) },
          { label: 'Completed', value: String(filteredBookings.filter((b) => b.visitStatus === 'completed').length) },
          { label: 'Late Check-Ins', value: String(filteredBookings.filter((b) => b.attendance === 'late').length) },
          { label: 'Cancelled / No-Show', value: String(filteredBookings.filter((b) => b.visitStatus === 'cancelled' || b.visitStatus === 'no_show').length) },
        ],
      };
    }
    if (reportType === 'utilisation') {
      const headers = ['Therapist', 'Branch', 'Shift', 'Max/Day', 'Booked', 'Completed', 'Cancelled'];
      const activeTh = therapists.filter((t) => t.status !== 'archived' && (branchFilter === 'ALL' || t.branch === branchFilter));
      const rows = activeTh.map((t) => {
        const list = filteredBookings.filter((b) => b.therapistId === t.id);
        return [
          t.alias,
          t.branch,
          t.shift,
          t.maxDailySessions,
          list.filter((b) => b.visitStatus !== 'cancelled').length,
          list.filter((b) => b.visitStatus === 'completed').length,
          list.filter((b) => b.visitStatus === 'cancelled').length,
        ];
      });
      const chart = activeTh.map((t) => ({
        name: t.alias.replace(' (Demo)', '').replace('PT ', ''),
        value: filteredBookings.filter((b) => b.therapistId === t.id && b.visitStatus !== 'cancelled').length,
      }));
      return {
        title: 'Therapist Utilisation Report',
        headers,
        rows,
        chart,
        totals: [
          { label: 'Active Therapists', value: String(activeTh.length) },
          { label: 'Total Booked', value: String(filteredBookings.filter((b) => b.visitStatus !== 'cancelled').length) },
          { label: 'Completed', value: String(filteredBookings.filter((b) => b.visitStatus === 'completed').length) },
          { label: 'Daily Capacity', value: String(activeTh.reduce((s, t) => s + t.maxDailySessions, 0)) },
        ],
      };
    }
    if (reportType === 'packages') {
      const headers = ['Ref ID', 'Client', 'Plan', 'Purchased', 'Used', 'Remaining', 'Fee (INR)', 'Status', 'End Date'];
      const rows = packages.map((p) => [
        p.refId,
        clientMap.get(p.clientId) ?? '',
        p.planName,
        p.purchasedSessions,
        p.usedSessions,
        getPackageRemaining(p),
        p.feeInr,
        p.status,
        p.endDate,
      ]);
      const chart = packages.map((p) => ({
        name: p.refId.replace('PKG-2026-', '#'),
        value: getPackageRemaining(p),
      }));
      return {
        title: 'Packages & Wallet Balances Report',
        headers,
        rows,
        chart,
        totals: [
          { label: 'Total Wallets', value: String(packages.length) },
          { label: 'Purchased Sessions', value: String(packages.reduce((s, p) => s + p.purchasedSessions, 0)) },
          { label: 'Used Sessions', value: String(packages.reduce((s, p) => s + p.usedSessions, 0)) },
          { label: 'Remaining Credits', value: String(packages.reduce((s, p) => s + getPackageRemaining(p), 0)) },
        ],
      };
    }
    // financial
    const headers = ['Invoice', 'Client', 'Issue Date', 'Due Date', 'Net Charge', 'Paid (Demo)', 'Balance', 'Status'];
    const rows = filteredInvoices.map((i) => [
      i.refId,
      clientMap.get(i.clientId) ?? '',
      formatDisplayDate(i.issueDate),
      formatDisplayDate(i.dueDate),
      i.netChargeInr,
      i.paidInr,
      i.balanceInr,
      i.status,
    ]);
    const chart = ['paid', 'partial', 'issued', 'overdue', 'draft'].map((st) => ({
      name: st,
      value: filteredInvoices.filter((i) => i.status === st).reduce((s, i) => s + i.netChargeInr, 0),
    }));
    return {
      title: 'Financial Summary Report (DEMO INR)',
      headers,
      rows,
      chart,
      totals: [
        { label: 'Invoices', value: String(filteredInvoices.length) },
        { label: 'Total Billed', value: formatInr(filteredInvoices.reduce((s, i) => s + i.netChargeInr, 0)) },
        { label: 'Collected (Demo)', value: formatInr(filteredInvoices.reduce((s, i) => s + i.paidInr, 0)) },
        { label: 'Outstanding', value: formatInr(filteredInvoices.reduce((s, i) => s + i.balanceInr, 0)) },
      ],
    };
  }, [reportType, filteredBookings, filteredInvoices, therapists, packages, clientMap, therapistMap, branchFilter]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Reports Centre"
        subtitle="Operational metrics, charts, and exports computed strictly from current filtered demo store data."
        actions={
          perms.export && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToCsv(`LEO-PhysioTrack-${reportType}-DEMO`, dataset.headers, dataset.rows);
                  toast.success('CSV exported');
                }}
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  exportToExcel(`LEO-PhysioTrack-${reportType}-DEMO`, reportType, dataset.headers, dataset.rows);
                  toast.success('Excel exported');
                }}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  exportTablePdf(dataset.title, `Branch: ${branchFilter}`, dataset.headers, dataset.rows, settings, `LEO-PhysioTrack-${reportType}-DEMO`);
                  toast.success('PDF generated');
                }}
              >
                <FileText className="h-3.5 w-3.5" /> PDF
              </Button>
            </>
          )
        }
      />

      {/* Selector & Filters */}
      <Card className="p-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Select value={reportType} onChange={(e) => setReportType(e.target.value as typeof reportType)}>
          <option value="attendance">Attendance & Visits</option>
          <option value="utilisation">Therapist Utilisation</option>
          <option value="packages">Package Wallet Balances</option>
          <option value="financial">Financial Summary (INR)</option>
        </Select>
        <Select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)}>
          <option value="ALL">All Branches</option>
          {settings.branches.map((br) => <option key={br} value={br}>{br}</option>)}
        </Select>
        <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} aria-label="From date" />
        <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} aria-label="To date" />
      </Card>

      {/* Summary Totals */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {dataset.totals.map((t) => (
          <Card key={t.label} className="p-4">
            <div className="text-xs text-slate-500">{t.label}</div>
            <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{t.value}</div>
          </Card>
        ))}
      </div>

      {/* Chart */}
      <Card className="p-5">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">{dataset.title}</h2>
        <div className="h-60">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dataset.chart} margin={{ top: 4, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#4a7c6f" radius={[5, 5, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Underlying Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
              <tr>
                {dataset.headers.map((h) => (
                  <th key={h} className="px-4 py-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {dataset.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      {dataset.headers[ci] === 'Status' || dataset.headers[ci] === 'Attendance' ? (
                        <StatusBadge status={String(cell)} />
                      ) : (
                        String(cell)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
