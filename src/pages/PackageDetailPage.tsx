import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, RotateCcw, Wallet } from 'lucide-react';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES } from '../data/roles';
import { toast } from '../store/useToastStore';
import { formatDateTime, formatDisplayDate, formatInr, getPackageRemaining } from '../utils/domainRules';
import { Button, Card, EmptyState, Field, Modal, StatusBadge, Textarea } from '../components/ui/Primitives';

export function PackageDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { activeRole, packages, clients, packageLedger, bookings, settings, reversePackageRedemption } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.packages;

  const pkg = packages.find((p) => p.id === id);
  const client = pkg ? clients.find((c) => c.id === pkg.clientId) : undefined;
  const ledger = packageLedger
    .filter((l) => l.packageId === id)
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  const [reversalOpen, setReversalOpen] = useState(false);
  const [reversalReason, setReversalReason] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState<string | undefined>(undefined);

  if (!pkg) {
    return (
      <EmptyState
        icon={<Wallet className="h-5 w-5" />}
        title="Package not found"
        description="The requested session wallet could not be located."
        action={<Button onClick={() => navigate('/packages')}>Back to Packages</Button>}
      />
    );
  }

  const remaining = getPackageRemaining(pkg);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link to="/packages">
            <Button variant="outline" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">{pkg.planName}</h1>
              <StatusBadge status={pkg.status} />
            </div>
            <p className="text-xs text-slate-500">
              {pkg.refId} • Client: {client?.alias ?? '—'} • Fee: {formatInr(pkg.feeInr)}
            </p>
          </div>
        </div>
        {perms.reverse && pkg.usedSessions > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSelectedBookingId(undefined);
              setReversalReason('');
              setReversalOpen(true);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Audited Reversal (+1)
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Purchased</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-slate-100">{pkg.purchasedSessions}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Redeemed</div>
          <div className="mt-1 text-2xl font-bold text-brand-700 dark:text-brand-300">{pkg.usedSessions}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Remaining Balance</div>
          <div className="mt-1 text-2xl font-bold text-sage-700 dark:text-sage-300">{remaining}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Validity Window</div>
          <div className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {formatDisplayDate(pkg.startDate, settings.dateFormat)} – {formatDisplayDate(pkg.endDate, settings.dateFormat)}
          </div>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Immutable Session Wallet Ledger ({ledger.length} entries)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Delta</th>
                <th className="px-4 py-3">Reason / Reference</th>
                <th className="px-4 py-3">Performed By</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ledger.map((entry) => {
                const linkedBooking = entry.bookingId ? bookings.find((b) => b.id === entry.bookingId) : undefined;
                return (
                  <tr key={entry.id}>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDateTime(entry.timestamp)}</td>
                    <td className="px-4 py-3"><StatusBadge status={entry.type === 'redemption' ? 'issued' : entry.type === 'reversal' ? 'partial' : 'active'} label={entry.type} /></td>
                    <td className={`px-4 py-3 font-bold ${entry.delta > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {entry.reason}
                      {linkedBooking && <span className="ml-1.5 font-mono text-[10px] text-slate-400">({linkedBooking.refId})</span>}
                    </td>
                    <td className="px-4 py-3 text-slate-500">{entry.performedBy}</td>
                    <td className="px-4 py-3 text-right">
                      {perms.reverse && entry.type === 'redemption' && linkedBooking?.packageDeducted && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSelectedBookingId(linkedBooking.id);
                            setReversalReason('');
                            setReversalOpen(true);
                          }}
                        >
                          Reverse
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={reversalOpen}
        onClose={() => setReversalOpen(false)}
        title="Audited Session Reversal"
        subtitle="Restores +1 session credit and appends a permanent reversal entry to the ledger."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setReversalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              onClick={() => {
                const res = reversePackageRedemption(pkg.id, selectedBookingId, reversalReason);
                if (!res.ok) {
                  toast.error('Reversal failed', res.error);
                  return;
                }
                toast.success('Reversal recorded', 'Restored +1 session credit with audit log.');
                setReversalOpen(false);
              }}
            >
              Confirm Reversal
            </Button>
          </>
        }
      >
        <Field label="Audit Reason (Required)" required>
          <Textarea
            rows={3}
            value={reversalReason}
            onChange={(e) => setReversalReason(e.target.value)}
            placeholder="e.g., Accidental duplicate completion entry..."
          />
        </Field>
      </Modal>
    </div>
  );
}
