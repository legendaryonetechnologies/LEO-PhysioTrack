import { format, parseISO, isValid } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import type { BookingRecord, InvoiceRecord, InvoiceStatus, PackageRecord, PackageLedgerEntry } from '../types/domain';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? roundCurrency(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatDisplayDate(dateStr?: string, fmt: string = 'dd MMM yyyy'): string {
  if (!dateStr) return '—';
  const parsed = dateStr.length === 10 ? parseISO(`${dateStr}T00:00:00`) : parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, fmt);
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return iso;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getEndTime(startTime: string, durationMinutes: number): string {
  return minutesToTime(timeToMinutes(startTime) + durationMinutes);
}

/**
 * Checks whether two time intervals [startA, endA) and [startB, endB) overlap.
 */
export function timeRangesOverlap(
  startA: string,
  durationA: number,
  startB: string,
  durationB: number
): boolean {
  const a1 = timeToMinutes(startA);
  const a2 = a1 + durationA;
  const b1 = timeToMinutes(startB);
  const b2 = b1 + durationB;
  return a1 < b2 && b1 < a2;
}

/**
 * Detects conflicting bookings for the same therapist OR the same client on the same date.
 * Ignores cancelled and no_show bookings, as well as an optional excluded booking ID (for editing).
 */
export function findBookingConflict(
  bookings: BookingRecord[],
  candidate: {
    id?: string;
    therapistId: string;
    clientId: string;
    date: string;
    startTime: string;
    durationMinutes: number;
  }
): { conflict: boolean; reason?: string; conflictingBooking?: BookingRecord } {
  for (const existing of bookings) {
    if (candidate.id && existing.id === candidate.id) continue;
    if (existing.date !== candidate.date) continue;
    if (existing.visitStatus === 'cancelled' || existing.visitStatus === 'no_show') continue;

    if (
      timeRangesOverlap(
        existing.startTime,
        existing.durationMinutes,
        candidate.startTime,
        candidate.durationMinutes
      )
    ) {
      if (existing.therapistId === candidate.therapistId) {
        return {
          conflict: true,
          reason: `Therapist already booked (${existing.refId}) from ${existing.startTime} to ${getEndTime(existing.startTime, existing.durationMinutes)}.`,
          conflictingBooking: existing,
        };
      }
      if (existing.clientId === candidate.clientId) {
        return {
          conflict: true,
          reason: `Client already has a booking (${existing.refId}) from ${existing.startTime} to ${getEndTime(existing.startTime, existing.durationMinutes)}.`,
          conflictingBooking: existing,
        };
      }
    }
  }
  return { conflict: false };
}

/**
 * Computes remaining sessions for a package cleanly from its purchased and used counts.
 */
export function getPackageRemaining(pkg: PackageRecord): number {
  return Math.max(0, pkg.purchasedSessions - pkg.usedSessions);
}

/**
 * Derives used sessions strictly from the package ledger entries.
 * purchase sets initial credit; redemption subtracts (-1); reversal restores (+1).
 */
export function computeUsedSessionsFromLedger(
  packageId: string,
  ledger: PackageLedgerEntry[]
): number {
  let netUsed = 0;
  for (const entry of ledger) {
    if (entry.packageId !== packageId) continue;
    if (entry.type === 'redemption') netUsed += Math.abs(entry.delta);
    if (entry.type === 'reversal') netUsed -= Math.abs(entry.delta);
    if (entry.type === 'adjustment') netUsed -= entry.delta;
  }
  return Math.max(0, netUsed);
}

/**
 * Recomputes invoice net charge, paid, balance, and status cleanly from payments.
 */
export function recalculateInvoice(
  invoice: Pick<InvoiceRecord, 'chargeInr' | 'discountInr' | 'payments' | 'dueDate' | 'status'>,
  todayStr: string = format(new Date(), 'yyyy-MM-dd')
): { netChargeInr: number; paidInr: number; balanceInr: number; status: InvoiceStatus } {
  const netChargeInr = roundCurrency(Math.max(0, invoice.chargeInr - invoice.discountInr));
  const paidInr = roundCurrency(
    invoice.payments
      .filter((p) => !p.reversed)
      .reduce((sum, p) => sum + Math.max(0, p.amountInr), 0)
  );
  const balanceInr = roundCurrency(Math.max(0, netChargeInr - paidInr));

  let status: InvoiceStatus = invoice.status;
  if (invoice.status === 'voided' || invoice.status === 'reversed') {
    status = invoice.status;
  } else if (invoice.status === 'draft' && paidInr === 0) {
    status = 'draft';
  } else if (balanceInr <= 0 && netChargeInr > 0) {
    status = 'paid';
  } else if (paidInr > 0 && balanceInr > 0) {
    status = 'partial';
  } else if (invoice.dueDate && invoice.dueDate < todayStr && balanceInr > 0) {
    status = 'overdue';
  } else {
    status = 'issued';
  }

  return { netChargeInr, paidInr, balanceInr, status };
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function nextRefId(prefix: string, existingRefs: string[]): string {
  const year = new Date().getFullYear();
  let maxNum = 0;
  for (const ref of existingRefs) {
    const match = ref.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  const padded = String(maxNum + 1).padStart(3, '0');
  return prefix.includes('{YYYY}')
    ? `${prefix.replace('{YYYY}', String(year))}-${padded}`
    : `${prefix}-${year}-${padded}`;
}

export function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}
