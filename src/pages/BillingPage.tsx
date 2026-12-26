import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Receipt, BellRing, Printer, CheckCircle2, RotateCcw, Ban, Download } from 'lucide-react';
import { addDays, format } from 'date-fns';
import { usePhysioStore } from '../store/usePhysioStore';
import { ROLES, getRoleLabel } from '../data/roles';
import { toast } from '../store/useToastStore';
import type { FollowUpType, InvoiceRecord, PaymentMethodDemo } from '../types/domain';
import { formatDisplayDate, formatInr, todayIsoDate } from '../utils/domainRules';
import { exportInvoicePdf, exportToCsv } from '../utils/exportUtils';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export function BillingPage() {
  const {
    activeRole,
    invoices,
    followUps,
    clients,
    settings,
    createInvoice,
    postPayment,
    reversePayment,
    voidInvoice,
    createFollowUp,
    updateFollowUpStatus,
  } = usePhysioStore();
  const perms = ROLES[activeRole].permissions.billing;
  const [searchParams, setSearchParams] = useSearchParams();

  const [tab, setTab] = useState<'invoices' | 'followups'>(searchParams.get('tab') === 'followups' ? 'followups' : 'invoices');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedInv, setSelectedInv] = useState<InvoiceRecord | null>(null);
  const [newInvOpen, setNewInvOpen] = useState(false);
  const [newFollowOpen, setNewFollowOpen] = useState(false);
  const [payForm, setPayForm] = useState({ amountInr: 0, method: 'UPI (Demo)' as PaymentMethodDemo, reference: '', date: todayIsoDate() });

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const activeClients = clients.filter((c) => c.status !== 'archived');

  const [invForm, setInvForm] = useState({
    clientId: activeClients[0]?.id ?? '',
    description: '',
    chargeInr: 750,
    discountInr: 0,
    dueDate: format(addDays(new Date(), 7), 'yyyy-MM-dd'),
    notes: '',
  });

  const [followForm, setFollowForm] = useState({
    clientId: activeClients[0]?.id ?? '',
    type: 'payment_reminder' as FollowUpType,
    dueDate: format(addDays(new Date(), 2), 'yyyy-MM-dd'),
    assignedStaff: getRoleLabel(activeRole),
    note: '',
  });

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'followups') setTab('followups');
    const invId = searchParams.get('invoice');
    if (invId) {
      const found = invoices.find((i) => i.id === invId);
      if (found) {
        setSelectedInv(found);
        setPayForm((p) => ({ ...p, amountInr: found.balanceInr }));
      }
      setSearchParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filteredInvoices = useMemo(
    () => invoices.filter((i) => (statusFilter === 'ALL' ? true : i.status === statusFilter)),
    [invoices, statusFilter]
  );

  const summary = useMemo(() => {
    const valid = invoices.filter((i) => i.status !== 'voided' && i.status !== 'reversed');
    return {
      billed: valid.reduce((s, i) => s + i.netChargeInr, 0),
      collected: valid.reduce((s, i) => s + i.paidInr, 0),
      outstanding: valid.reduce((s, i) => s + i.balanceInr, 0),
    };
  }, [invoices]);

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!invForm.description.trim()) {
      toast.error('Description required');
      return;
    }
    const res = createInvoice({
      clientId: invForm.clientId,
      sourceType: 'manual',
      description: invForm.description.trim(),
      chargeInr: Number(invForm.chargeInr),
      discountInr: Number(invForm.discountInr),
      issueDate: todayIsoDate(),
      dueDate: invForm.dueDate,
      assignedStaff: getRoleLabel(activeRole),
      notes: invForm.notes,
      status: 'issued',
    });
    if (res.ok) {
      toast.success('Demo invoice created', res.data?.refId);
      setNewInvOpen(false);
    }
  };

  const handleCreateFollowUp = (e: React.FormEvent) => {
    e.preventDefault();
    if (!followForm.note.trim()) {
      toast.error('Note required');
      return;
    }
    const res = createFollowUp({
      clientId: followForm.clientId,
      type: followForm.type,
      dueDate: followForm.dueDate,
      assignedStaff: followForm.assignedStaff,
      note: followForm.note.trim(),
      status: 'open',
    });
    if (res.ok) {
      toast.success('Follow-up scheduled', res.data?.refId);
      setNewFollowOpen(false);
    }
  };

  const liveSelectedInv = selectedInv ? invoices.find((i) => i.id === selectedInv.id) ?? null : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Billing & Follow-up"
        subtitle="Fictional demo receipts, simulated payment entries, outstanding balances, and follow-up queue."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                exportToCsv(
                  'LEO-PhysioTrack-Invoices-DEMO',
                  ['Ref ID', 'Client', 'Description', 'Charge', 'Discount', 'Net', 'Paid', 'Balance', 'Status', 'Due Date'],
                  filteredInvoices.map((i) => [
                    i.refId,
                    clientMap.get(i.clientId)?.alias ?? i.clientId,
                    i.description,
                    i.chargeInr,
                    i.discountInr,
                    i.netChargeInr,
                    i.paidInr,
                    i.balanceInr,
                    i.status,
                    i.dueDate,
                  ])
                );
                toast.success('Invoices exported', 'CSV downloaded.');
              }}
            >
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
            {tab === 'invoices' && perms.create && (
              <Button size="sm" onClick={() => setNewInvOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> New Demo Invoice
              </Button>
            )}
            {tab === 'followups' && (
              <Button size="sm" variant="sage" onClick={() => setNewFollowOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Follow-Up
              </Button>
            )}
          </>
        }
      />

      {/* Summary strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <div className="text-xs text-slate-500">Total Billed (Demo)</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">{formatInr(summary.billed)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Collected (Demo)</div>
          <div className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-400">{formatInr(summary.collected)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-slate-500">Outstanding Balance</div>
          <div className="mt-1 text-xl font-bold text-rose-600 dark:text-rose-400">{formatInr(summary.outstanding)}</div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('invoices')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === 'invoices' ? 'border-brand-600 text-brand-700 dark:text-brand-300' : 'border-transparent text-slate-500'}`}
        >
          <Receipt className="h-4 w-4" /> Invoices & Receipts ({invoices.length})
        </button>
        <button
          onClick={() => setTab('followups')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium ${tab === 'followups' ? 'border-brand-600 text-brand-700 dark:text-brand-300' : 'border-transparent text-slate-500'}`}
        >
          <BellRing className="h-4 w-4" /> Follow-Up Queue ({followUps.filter((f) => f.status === 'open').length} open)
        </button>
      </div>

      {tab === 'invoices' ? (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'draft', 'issued', 'partial', 'paid', 'overdue', 'voided'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${statusFilter === st ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'}`}
              >
                {st}
              </button>
            ))}
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-950/60">
                  <tr>
                    <th className="px-4 py-3">Invoice</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Description</th>
                    <th className="px-4 py-3">Net Charge</th>
                    <th className="px-4 py-3">Paid</th>
                    <th className="px-4 py-3">Balance</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700 dark:text-slate-200">{inv.refId}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">{clientMap.get(inv.clientId)?.alias}</td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 max-w-[220px] truncate">{inv.description}</td>
                      <td className="px-4 py-3 font-medium">{formatInr(inv.netChargeInr)}</td>
                      <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400">{formatInr(inv.paidInr)}</td>
                      <td className="px-4 py-3 font-semibold text-rose-600 dark:text-rose-400">{formatInr(inv.balanceInr)}</td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDisplayDate(inv.dueDate, settings.dateFormat)}</td>
                      <td className="px-4 py-3"><StatusBadge status={inv.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedInv(inv);
                              setPayForm((p) => ({ ...p, amountInr: inv.balanceInr }));
                            }}
                          >
                            Manage
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title="Export DEMO Receipt PDF"
                            onClick={() => exportInvoicePdf(inv, clientMap.get(inv.clientId), settings)}
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {followUps.map((f) => (
            <Card key={f.id} className="p-4 flex flex-col justify-between gap-2.5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] text-slate-400">{f.refId} • {f.type.replace(/_/g, ' ')}</div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{clientMap.get(f.clientId)?.alias}</h3>
                  </div>
                  <StatusBadge status={f.status} />
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">{f.note}</p>
                <div className="mt-2 text-[11px] text-slate-400">
                  Due {formatDisplayDate(f.dueDate, settings.dateFormat)} • Assigned: {f.assignedStaff}
                </div>
              </div>
              {f.status === 'open' && (
                <div className="flex justify-end gap-1.5 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <Button size="sm" variant="ghost" onClick={() => { updateFollowUpStatus(f.id, 'dismissed'); toast.info('Dismissed', f.refId); }}>
                    Dismiss
                  </Button>
                  <Button size="sm" variant="sage" onClick={() => { updateFollowUpStatus(f.id, 'completed'); toast.success('Follow-up completed', f.refId); }}>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Done
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Invoice Detail & Payment Modal */}
      {liveSelectedInv && (
        <Modal
          open={!!liveSelectedInv}
          onClose={() => setSelectedInv(null)}
          title={`${liveSelectedInv.refId} — ${clientMap.get(liveSelectedInv.clientId)?.alias}`}
          subtitle="Simulated payment ledger only. No real money is collected or processed."
          footer={
            <div className="flex w-full justify-between">
              <Button variant="outline" size="sm" onClick={() => exportInvoicePdf(liveSelectedInv, clientMap.get(liveSelectedInv.clientId), settings)}>
                <Printer className="h-3.5 w-3.5" /> Download DEMO PDF
              </Button>
              {perms.reverse && liveSelectedInv.status !== 'voided' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    voidInvoice(liveSelectedInv.id, 'Voided in demo billing workspace.');
                    toast.warning('Invoice voided', liveSelectedInv.refId);
                  }}
                >
                  <Ban className="h-3.5 w-3.5" /> Void
                </Button>
              )}
            </div>
          }
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-950/60">
              <div><span className="text-slate-400">Net Charge</span><div className="font-bold text-sm">{formatInr(liveSelectedInv.netChargeInr)}</div></div>
              <div><span className="text-slate-400">Paid (Demo)</span><div className="font-bold text-sm text-emerald-700">{formatInr(liveSelectedInv.paidInr)}</div></div>
              <div><span className="text-slate-400">Balance Due</span><div className="font-bold text-sm text-rose-600">{formatInr(liveSelectedInv.balanceInr)}</div></div>
            </div>

            {perms.postPayment && liveSelectedInv.balanceInr > 0 && liveSelectedInv.status !== 'voided' && (
              <div className="rounded-lg border border-slate-200 p-3 space-y-2.5 dark:border-slate-700">
                <div className="font-semibold text-slate-800 dark:text-slate-200">Record Demo Payment</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Field label="Amount (INR)">
                    <Input type="number" min={1} max={liveSelectedInv.balanceInr} value={payForm.amountInr} onChange={(e) => setPayForm({ ...payForm, amountInr: Number(e.target.value) })} />
                  </Field>
                  <Field label="Method (Simulated)">
                    <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as PaymentMethodDemo })}>
                      <option>UPI (Demo)</option>
                      <option>Cash (Demo)</option>
                      <option>Card (Demo)</option>
                      <option>Bank Transfer (Demo)</option>
                    </Select>
                  </Field>
                  <Field label="Reference">
                    <Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} placeholder="DEMO-REF-001" />
                  </Field>
                  <Field label="Date">
                    <Input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
                  </Field>
                </div>
                <Button
                  size="sm"
                  variant="sage"
                  onClick={() => {
                    const res = postPayment(liveSelectedInv.id, payForm);
                    if (!res.ok) toast.error('Payment failed', res.error);
                    else {
                      toast.success('Demo payment posted', `${formatInr(payForm.amountInr)} recorded.`);
                      setPayForm((p) => ({ ...p, amountInr: 0, reference: '' }));
                    }
                  }}
                >
                  Post Payment Entry
                </Button>
              </div>
            )}

            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1.5">Payment History ({liveSelectedInv.payments.length})</div>
              {liveSelectedInv.payments.length === 0 ? (
                <p className="text-slate-400">No payments posted yet.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {liveSelectedInv.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between py-2">
                      <div>
                        <span className={`font-semibold ${p.reversed ? 'line-through text-slate-400' : ''}`}>{formatInr(p.amountInr)}</span>
                        <span className="ml-2 text-slate-500">{p.method} • {p.reference} • {formatDisplayDate(p.date)}</span>
                      </div>
                      {perms.reverse && !p.reversed && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            reversePayment(liveSelectedInv.id, p.id, 'Audited demo reversal.');
                            toast.warning('Payment reversed');
                          }}
                        >
                          <RotateCcw className="h-3.5 w-3.5" /> Reverse
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* New Invoice Modal */}
      <Modal
        open={newInvOpen}
        onClose={() => setNewInvOpen(false)}
        title="Create Demo Invoice"
        footer={
          <>
            <Button variant="outline" onClick={() => setNewInvOpen(false)}>Cancel</Button>
            <Button type="submit" form="inv-form">Create Invoice</Button>
          </>
        }
      >
        <form id="inv-form" onSubmit={handleCreateInvoice} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Client" required>
            <Select value={invForm.clientId} onChange={(e) => setInvForm({ ...invForm, clientId: e.target.value })}>
              {activeClients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
            </Select>
          </Field>
          <Field label="Due Date" required>
            <Input type="date" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Description" required>
              <Input value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} placeholder="e.g., Single Mobility Session Fee (Demo)" />
            </Field>
          </div>
          <Field label="Charge (INR)" required>
            <Input type="number" min={0} value={invForm.chargeInr} onChange={(e) => setInvForm({ ...invForm, chargeInr: Number(e.target.value) })} />
          </Field>
          <Field label="Discount (INR)">
            <Input type="number" min={0} value={invForm.discountInr} onChange={(e) => setInvForm({ ...invForm, discountInr: Number(e.target.value) })} />
          </Field>
        </form>
      </Modal>

      {/* New Follow-Up Modal */}
      <Modal
        open={newFollowOpen}
        onClose={() => setNewFollowOpen(false)}
        title="Schedule Follow-Up Task"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setNewFollowOpen(false)}>Cancel</Button>
            <Button type="submit" form="fup-form" variant="sage">Save Follow-Up</Button>
          </>
        }
      >
        <form id="fup-form" onSubmit={handleCreateFollowUp} className="space-y-3">
          <Field label="Client" required>
            <Select value={followForm.clientId} onChange={(e) => setFollowForm({ ...followForm, clientId: e.target.value })}>
              {activeClients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
            </Select>
          </Field>
          <Field label="Follow-Up Type" required>
            <Select value={followForm.type} onChange={(e) => setFollowForm({ ...followForm, type: e.target.value as FollowUpType })}>
              <option value="payment_reminder">Payment Reminder</option>
              <option value="renewal_check">Renewal Check</option>
              <option value="attendance_check">Attendance Check</option>
              <option value="progress_review">Progress Review</option>
            </Select>
          </Field>
          <Field label="Due Date" required>
            <Input type="date" value={followForm.dueDate} onChange={(e) => setFollowForm({ ...followForm, dueDate: e.target.value })} />
          </Field>
          <Field label="Note" required>
            <Textarea rows={3} value={followForm.note} onChange={(e) => setFollowForm({ ...followForm, note: e.target.value })} />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
