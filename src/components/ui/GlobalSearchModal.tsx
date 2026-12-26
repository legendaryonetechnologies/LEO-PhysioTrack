import { useMemo, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Users, CalendarDays, FileText, Wallet, Receipt, Stethoscope, ArrowRight } from 'lucide-react';
import { usePhysioStore } from '../../store/usePhysioStore';
import { Modal } from './Primitives';

interface SearchResult {
  id: string;
  category: string;
  title: string;
  subtitle: string;
  route: string;
  icon: typeof Users;
}

export function GlobalSearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { clients, therapists, bookings, sessions, packages, invoices } = usePhysioStore();

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const out: SearchResult[] = [];
    const clientMap = new Map(clients.map((c) => [c.id, c.alias]));

    for (const c of clients) {
      if (!q || c.alias.toLowerCase().includes(q) || c.refId.toLowerCase().includes(q) || c.referralLabel.toLowerCase().includes(q)) {
        out.push({ id: c.id, category: 'Client', title: `${c.alias}`, subtitle: `${c.refId} • ${c.referralLabel}`, route: `/clients/${c.id}`, icon: Users });
      }
    }
    for (const b of bookings) {
      const cName = clientMap.get(b.clientId) ?? '';
      if (!q || b.refId.toLowerCase().includes(q) || cName.toLowerCase().includes(q) || b.serviceNameSnapshot.toLowerCase().includes(q)) {
        out.push({ id: b.id, category: 'Booking', title: `${b.refId} — ${cName}`, subtitle: `${b.date} ${b.startTime} • ${b.visitStatus}`, route: `/bookings?selected=${b.id}`, icon: CalendarDays });
      }
    }
    for (const s of sessions) {
      const cName = clientMap.get(s.clientId) ?? '';
      if (!q || s.refId.toLowerCase().includes(q) || cName.toLowerCase().includes(q) || s.notes.toLowerCase().includes(q)) {
        out.push({ id: s.id, category: 'Session Note', title: `${s.refId} — ${cName}`, subtitle: `${s.sessionDate} • ${s.reviewStatus}`, route: `/sessions?selected=${s.id}`, icon: FileText });
      }
    }
    for (const p of packages) {
      const cName = clientMap.get(p.clientId) ?? '';
      if (!q || p.refId.toLowerCase().includes(q) || p.planName.toLowerCase().includes(q) || cName.toLowerCase().includes(q)) {
        out.push({ id: p.id, category: 'Package', title: `${p.planName} (${p.refId})`, subtitle: `${cName} • ${p.purchasedSessions - p.usedSessions} left`, route: `/packages/${p.id}`, icon: Wallet });
      }
    }
    for (const inv of invoices) {
      const cName = clientMap.get(inv.clientId) ?? '';
      if (!q || inv.refId.toLowerCase().includes(q) || cName.toLowerCase().includes(q) || inv.description.toLowerCase().includes(q)) {
        out.push({ id: inv.id, category: 'Invoice', title: `${inv.refId} — ${cName}`, subtitle: `${inv.status} • ₹${inv.balanceInr} due`, route: `/billing?invoice=${inv.id}`, icon: Receipt });
      }
    }
    for (const t of therapists) {
      if (!q || t.alias.toLowerCase().includes(q) || t.refId.toLowerCase().includes(q) || t.roleSpecialtyLabel.toLowerCase().includes(q)) {
        out.push({ id: t.id, category: 'Therapist', title: t.alias, subtitle: `${t.refId} • ${t.roleSpecialtyLabel}`, route: `/therapists`, icon: Stethoscope });
      }
    }
    return out.slice(0, 18);
  }, [query, clients, therapists, bookings, sessions, packages, invoices]);

  return (
    <Modal open={open} onClose={onClose} title="Global Search" subtitle="Find clients, bookings, session records, packages, invoices, or therapists." size="md">
      <div className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name, alias, ref ID (e.g., CLT-2026-001, BKG, INV)..."
            className="h-10 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-brand-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
        </div>
        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {results.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No matching records found.</p>
          ) : (
            results.map((r) => {
              const Icon = r.icon;
              return (
                <button
                  key={`${r.category}-${r.id}`}
                  onClick={() => {
                    navigate(r.route);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 px-2 py-2.5 text-left hover:bg-slate-50 rounded-lg transition-colors dark:hover:bg-slate-800/70"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{r.title}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {r.category}
                      </span>
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">{r.subtitle}</div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
}
