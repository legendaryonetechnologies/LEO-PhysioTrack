import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type {
  ActivityLog,
  AppSettings,
  AttendanceStatus,
  BookingRecord,
  ClientRecord,
  DeductionPolicy,
  FollowUpRecord,
  InvoiceRecord,
  PackageLedgerEntry,
  PackageRecord,
  PaymentMethodDemo,
  PhysioTrackDataState,
  RoleId,
  ServiceRecord,
  SessionDocRecord,
  SessionReviewStatus,
  TherapistRecord,
} from '../types/domain';
import { createSeedState, SCHEMA_VERSION } from '../data/seedData';
import { getRoleLabel } from '../data/roles';
import {
  findBookingConflict,
  generateId,
  getPackageRemaining,
  nextRefId,
  recalculateInvoice,
  roundCurrency,
  todayIsoDate,
} from '../utils/domainRules';
import { backupStateSchema, validateBackupIntegrity } from '../utils/validation';

const STORAGE_KEY = 'leo_physiotrack_state_v1';

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface PhysioStoreActions {
  // Role & Theme
  setRole: (role: RoleId) => void;
  setTheme: (theme: AppSettings['theme']) => void;
  updateSettings: (patch: Partial<AppSettings>) => ActionResult;

  // Clients
  createClient: (input: Omit<ClientRecord, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult<ClientRecord>;
  updateClient: (id: string, patch: Partial<ClientRecord>) => ActionResult;
  archiveClient: (id: string) => ActionResult;
  restoreClient: (id: string) => ActionResult;
  duplicateClient: (id: string) => ActionResult<ClientRecord>;

  // Therapists & Services
  createTherapist: (input: Omit<TherapistRecord, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult<TherapistRecord>;
  updateTherapist: (id: string, patch: Partial<TherapistRecord>) => ActionResult;
  archiveTherapist: (id: string) => ActionResult;
  createService: (input: Omit<ServiceRecord, 'id' | 'createdAt' | 'updatedAt'>) => ActionResult<ServiceRecord>;
  updateService: (id: string, patch: Partial<ServiceRecord>) => ActionResult;
  archiveService: (id: string) => ActionResult;

  // Bookings & Check-in
  createBooking: (input: {
    clientId: string;
    serviceId: string;
    therapistId: string;
    packageId?: string;
    date: string;
    startTime: string;
    durationMinutes: number;
    deductionPolicy: DeductionPolicy;
    notes: string;
    branch: string;
  }) => ActionResult<BookingRecord>;
  updateBooking: (id: string, patch: Partial<BookingRecord>) => ActionResult;
  checkInBooking: (id: string, attendance: 'present' | 'late') => ActionResult;
  completeBooking: (id: string) => ActionResult;
  cancelBooking: (id: string, reason: string) => ActionResult;
  markNoShowBooking: (id: string) => ActionResult;

  // Session Documentation
  createSessionDoc: (input: Omit<SessionDocRecord, 'id' | 'refId' | 'revisions' | 'createdAt' | 'updatedAt'>) => ActionResult<SessionDocRecord>;
  updateSessionDoc: (id: string, patch: Partial<SessionDocRecord>, summary: string) => ActionResult;
  reviewSessionDoc: (id: string, status: SessionReviewStatus, comment?: string) => ActionResult;

  // Packages & Wallets
  createPackage: (
    input: {
      clientId: string;
      planName: string;
      purchasedSessions: number;
      startDate: string;
      endDate: string;
      renewalDate?: string;
      feeInr: number;
      freezeNote?: string;
    },
    autoCreateInvoice?: boolean
  ) => ActionResult<PackageRecord>;
  updatePackage: (id: string, patch: Partial<PackageRecord>) => ActionResult;
  toggleFreezePackage: (id: string, freeze: boolean, note?: string) => ActionResult;
  reversePackageRedemption: (packageId: string, bookingId: string | undefined, reason: string) => ActionResult;

  // Billing & Follow-ups
  createInvoice: (input: {
    clientId: string;
    sourceType: 'booking' | 'package' | 'manual';
    bookingId?: string;
    packageId?: string;
    description: string;
    chargeInr: number;
    discountInr: number;
    issueDate: string;
    dueDate: string;
    reminderDate?: string;
    assignedStaff: string;
    notes: string;
    status?: 'draft' | 'issued';
  }) => ActionResult<InvoiceRecord>;
  postPayment: (
    invoiceId: string,
    payment: { amountInr: number; method: PaymentMethodDemo; reference: string; date: string }
  ) => ActionResult;
  reversePayment: (invoiceId: string, paymentId: string, reason: string) => ActionResult;
  voidInvoice: (invoiceId: string, reason: string) => ActionResult;
  createFollowUp: (input: Omit<FollowUpRecord, 'id' | 'refId' | 'createdAt'>) => ActionResult<FollowUpRecord>;
  updateFollowUpStatus: (id: string, status: FollowUpRecord['status']) => ActionResult;

  // Data Management
  exportBackupJson: () => string;
  importBackupJson: (rawJson: string) => ActionResult<{ summary: string }>;
  resetDemoData: () => void;
}

export type PhysioStore = PhysioTrackDataState & PhysioStoreActions;

function makeActivity(
  role: RoleId,
  module: string,
  action: string,
  summary: string,
  entityId?: string,
  entityRef?: string
): ActivityLog {
  return {
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actor: getRoleLabel(role),
    role,
    module,
    action,
    entityId,
    entityRef,
    summary,
  };
}

export const usePhysioStore = create<PhysioStore>()(
  persist(
    (set, get) => ({
      ...createSeedState(),

      setRole: (role) => {
        set((s) => ({
          activeRole: role,
          lastSavedAt: new Date().toISOString(),
          activities: [
            makeActivity(role, 'Session', 'role_switch', `Switched active demo role to ${getRoleLabel(role)}.`),
            ...s.activities.slice(0, 199),
          ],
        }));
      },

      setTheme: (theme) => {
        set((s) => ({
          settings: { ...s.settings, theme },
          lastSavedAt: new Date().toISOString(),
        }));
      },

      updateSettings: (patch) => {
        const s = get();
        set({
          settings: { ...s.settings, ...patch },
          lastSavedAt: new Date().toISOString(),
          activities: [
            makeActivity(s.activeRole, 'Settings', 'update', 'Updated application settings.'),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- CLIENTS ---
      createClient: (input) => {
        const s = get();
        const duplicate = s.clients.some((c) => c.refId.toLowerCase() === input.refId.trim().toLowerCase());
        if (duplicate) {
          return { ok: false, error: `Reference ID "${input.refId}" already exists.` };
        }
        const now = new Date().toISOString();
        const record: ClientRecord = {
          ...input,
          id: generateId('clt'),
          createdAt: now,
          updatedAt: now,
        };
        set({
          clients: [record, ...s.clients],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Clients', 'create', `Created client ${record.alias} (${record.refId}).`, record.id, record.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateClient: (id, patch) => {
        const s = get();
        const existing = s.clients.find((c) => c.id === id);
        if (!existing) return { ok: false, error: 'Client not found.' };
        if (
          patch.refId &&
          patch.refId.trim().toLowerCase() !== existing.refId.toLowerCase() &&
          s.clients.some((c) => c.id !== id && c.refId.toLowerCase() === patch.refId!.trim().toLowerCase())
        ) {
          return { ok: false, error: `Reference ID "${patch.refId}" is already in use.` };
        }
        const now = new Date().toISOString();
        set({
          clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Clients', 'update', `Updated client ${existing.alias} (${existing.refId}).`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      archiveClient: (id) => {
        const s = get();
        const existing = s.clients.find((c) => c.id === id);
        if (!existing) return { ok: false, error: 'Client not found.' };
        const now = new Date().toISOString();
        set({
          clients: s.clients.map((c) => (c.id === id ? { ...c, status: 'archived', archivedAt: now, updatedAt: now } : c)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Clients', 'archive', `Archived client ${existing.alias} (${existing.refId}).`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      restoreClient: (id) => {
        const s = get();
        const existing = s.clients.find((c) => c.id === id);
        if (!existing) return { ok: false, error: 'Client not found.' };
        const now = new Date().toISOString();
        set({
          clients: s.clients.map((c) => (c.id === id ? { ...c, status: 'active', archivedAt: undefined, updatedAt: now } : c)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Clients', 'restore', `Restored client ${existing.alias} (${existing.refId}).`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      duplicateClient: (id) => {
        const s = get();
        const existing = s.clients.find((c) => c.id === id);
        if (!existing) return { ok: false, error: 'Client not found.' };
        const newRef = nextRefId(s.settings.numberingPrefixes.client, s.clients.map((c) => c.refId));
        return get().createClient({
          alias: `${existing.alias} (Copy)`,
          refId: newRef,
          contactLabel: existing.contactLabel,
          contactValue: existing.contactValue,
          referralLabel: existing.referralLabel,
          statedConcernNote: existing.statedConcernNote,
          consentRecord: 'Pending Form',
          consentRef: '',
          preferredTime: existing.preferredTime,
          branch: existing.branch,
          status: 'pending_review',
        });
      },

      // --- THERAPISTS & SERVICES ---
      createTherapist: (input) => {
        const s = get();
        if (s.therapists.some((t) => t.refId.toLowerCase() === input.refId.trim().toLowerCase())) {
          return { ok: false, error: `Therapist reference "${input.refId}" already exists.` };
        }
        const now = new Date().toISOString();
        const record: TherapistRecord = { ...input, id: generateId('thp'), createdAt: now, updatedAt: now };
        set({
          therapists: [record, ...s.therapists],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Therapists', 'create', `Added therapist ${record.alias} (${record.refId}).`, record.id, record.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateTherapist: (id, patch) => {
        const s = get();
        const existing = s.therapists.find((t) => t.id === id);
        if (!existing) return { ok: false, error: 'Therapist not found.' };
        const now = new Date().toISOString();
        set({
          therapists: s.therapists.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: now } : t)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Therapists', 'update', `Updated therapist ${existing.alias}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      archiveTherapist: (id) => {
        const s = get();
        const existing = s.therapists.find((t) => t.id === id);
        if (!existing) return { ok: false, error: 'Therapist not found.' };
        const now = new Date().toISOString();
        set({
          therapists: s.therapists.map((t) => (t.id === id ? { ...t, status: 'archived', updatedAt: now } : t)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Therapists', 'archive', `Archived therapist ${existing.alias}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      createService: (input) => {
        const s = get();
        if (s.services.some((sv) => sv.code.toLowerCase() === input.code.trim().toLowerCase())) {
          return { ok: false, error: `Service code "${input.code}" already exists.` };
        }
        const now = new Date().toISOString();
        const record: ServiceRecord = { ...input, id: generateId('svc'), createdAt: now, updatedAt: now };
        set({
          services: [record, ...s.services],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Services', 'create', `Added service ${record.name} (${record.code}).`, record.id, record.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateService: (id, patch) => {
        const s = get();
        const existing = s.services.find((sv) => sv.id === id);
        if (!existing) return { ok: false, error: 'Service not found.' };
        const now = new Date().toISOString();
        set({
          services: s.services.map((sv) => (sv.id === id ? { ...sv, ...patch, updatedAt: now } : sv)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Services', 'update', `Updated service ${existing.name}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      archiveService: (id) => {
        const s = get();
        const existing = s.services.find((sv) => sv.id === id);
        if (!existing) return { ok: false, error: 'Service not found.' };
        const now = new Date().toISOString();
        set({
          services: s.services.map((sv) => (sv.id === id ? { ...sv, status: 'archived', updatedAt: now } : sv)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Services', 'archive', `Archived service ${existing.name}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- BOOKINGS & CHECK-IN ---
      createBooking: (input) => {
        const s = get();
        const client = s.clients.find((c) => c.id === input.clientId);
        const service = s.services.find((sv) => sv.id === input.serviceId);
        const therapist = s.therapists.find((t) => t.id === input.therapistId);
        if (!client || !service || !therapist) {
          return { ok: false, error: 'Invalid client, service, or therapist selection.' };
        }
        if (therapist.status === 'on_leave' || therapist.status === 'archived') {
          return { ok: false, error: `${therapist.alias} is currently unavailable (${therapist.status}).` };
        }
        if (input.packageId) {
          const pkg = s.packages.find((p) => p.id === input.packageId);
          if (!pkg) return { ok: false, error: 'Selected package not found.' };
          if (pkg.status !== 'active') return { ok: false, error: `Package ${pkg.refId} is ${pkg.status} and cannot be used.` };
          if (getPackageRemaining(pkg) <= 0) return { ok: false, error: `Package ${pkg.refId} has 0 remaining sessions.` };
          if (!service.packageEligible) return { ok: false, error: `${service.name} is not eligible for package redemption.` };
        }

        const conflict = findBookingConflict(s.bookings, {
          therapistId: input.therapistId,
          clientId: input.clientId,
          date: input.date,
          startTime: input.startTime,
          durationMinutes: input.durationMinutes,
        });
        if (conflict.conflict) {
          return { ok: false, error: conflict.reason ?? 'Booking overlaps an existing slot.' };
        }

        const now = new Date().toISOString();
        const refId = nextRefId(s.settings.numberingPrefixes.booking, s.bookings.map((b) => b.refId));
        const record: BookingRecord = {
          id: generateId('bkg'),
          refId,
          clientId: input.clientId,
          serviceId: input.serviceId,
          therapistId: input.therapistId,
          packageId: input.packageId || undefined,
          date: input.date,
          startTime: input.startTime,
          durationMinutes: input.durationMinutes,
          servicePriceSnapshot: service.priceInr,
          serviceNameSnapshot: service.name,
          attendance: 'pending',
          visitStatus: 'scheduled',
          deductionPolicy: input.deductionPolicy,
          packageDeducted: false,
          notes: input.notes,
          branch: input.branch,
          createdAt: now,
          updatedAt: now,
        };
        set({
          bookings: [record, ...s.bookings],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'create', `Booked ${client.alias} with ${therapist.alias} on ${input.date} at ${input.startTime}.`, record.id, refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateBooking: (id, patch) => {
        const s = get();
        const existing = s.bookings.find((b) => b.id === id);
        if (!existing) return { ok: false, error: 'Booking not found.' };

        const merged = { ...existing, ...patch };
        if (patch.date || patch.startTime || patch.durationMinutes || patch.therapistId || patch.clientId) {
          const conflict = findBookingConflict(s.bookings, {
            id,
            therapistId: merged.therapistId,
            clientId: merged.clientId,
            date: merged.date,
            startTime: merged.startTime,
            durationMinutes: merged.durationMinutes,
          });
          if (conflict.conflict) return { ok: false, error: conflict.reason ?? 'Booking overlap detected.' };
        }
        const now = new Date().toISOString();
        set({
          bookings: s.bookings.map((b) => (b.id === id ? { ...merged, updatedAt: now } : b)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'update', `Updated booking ${existing.refId}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      checkInBooking: (id, attendance) => {
        const s = get();
        const existing = s.bookings.find((b) => b.id === id);
        if (!existing) return { ok: false, error: 'Booking not found.' };
        if (existing.visitStatus === 'cancelled' || existing.visitStatus === 'completed') {
          return { ok: false, error: `Cannot check in a ${existing.visitStatus} visit.` };
        }
        const now = new Date().toISOString();
        set({
          bookings: s.bookings.map((b) =>
            b.id === id
              ? {
                  ...b,
                  attendance,
                  visitStatus: 'checked_in',
                  checkedInAt: now,
                  updatedAt: now,
                }
              : b
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'check_in', `Checked in ${existing.refId} (${attendance}).`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      completeBooking: (id) => {
        const s = get();
        const booking = s.bookings.find((b) => b.id === id);
        if (!booking) return { ok: false, error: 'Booking not found.' };
        if (booking.visitStatus === 'completed') return { ok: false, error: 'Booking is already completed.' };
        if (booking.visitStatus === 'cancelled' || booking.visitStatus === 'no_show') {
          return { ok: false, error: `Cannot complete a ${booking.visitStatus} booking.` };
        }

        const now = new Date().toISOString();
        let nextPackages = s.packages;
        let nextLedger = s.packageLedger;
        let deducted = booking.packageDeducted;
        const logMessages: string[] = [`Completed visit ${booking.refId}.`];

        // Atomic package redemption if linked & eligible & not yet deducted
        const shouldDeduct =
          !!booking.packageId &&
          !booking.packageDeducted &&
          booking.deductionPolicy !== 'waived';

        if (shouldDeduct && booking.packageId) {
          const pkg = s.packages.find((p) => p.id === booking.packageId);
          if (!pkg) return { ok: false, error: 'Linked package not found.' };
          if (pkg.status !== 'active') return { ok: false, error: `Linked package ${pkg.refId} is ${pkg.status}. Unfreeze or change policy before completing.` };
          const rem = getPackageRemaining(pkg);
          if (rem <= 0) return { ok: false, error: `Package ${pkg.refId} has no remaining sessions to redeem.` };

          const newUsed = pkg.usedSessions + 1;
          const newStatus = newUsed >= pkg.purchasedSessions ? 'completed' : pkg.status;
          nextPackages = s.packages.map((p) =>
            p.id === pkg.id ? { ...p, usedSessions: newUsed, status: newStatus, updatedAt: now } : p
          );
          const entry: PackageLedgerEntry = {
            id: generateId('ldg'),
            packageId: pkg.id,
            bookingId: booking.id,
            type: 'redemption',
            delta: -1,
            reason: `Completed visit ${booking.refId}`,
            performedBy: getRoleLabel(s.activeRole),
            timestamp: now,
          };
          nextLedger = [entry, ...s.packageLedger];
          deducted = true;
          logMessages.push(`Redeemed 1 session from ${pkg.refId} (${pkg.purchasedSessions - newUsed} left).`);
        }

        const attendance: AttendanceStatus =
          booking.attendance === 'pending' ? 'present' : booking.attendance;

        set({
          bookings: s.bookings.map((b) =>
            b.id === id
              ? {
                  ...b,
                  attendance,
                  visitStatus: 'completed',
                  packageDeducted: deducted,
                  completedAt: now,
                  updatedAt: now,
                }
              : b
          ),
          packages: nextPackages,
          packageLedger: nextLedger,
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'complete', logMessages.join(' '), id, booking.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      cancelBooking: (id, reason) => {
        const s = get();
        const booking = s.bookings.find((b) => b.id === id);
        if (!booking) return { ok: false, error: 'Booking not found.' };
        if (booking.visitStatus === 'completed') return { ok: false, error: 'Completed bookings cannot be cancelled. Use audited reversal if needed.' };
        const now = new Date().toISOString();
        set({
          bookings: s.bookings.map((b) =>
            b.id === id
              ? { ...b, attendance: 'cancelled', visitStatus: 'cancelled', cancelledReason: reason, updatedAt: now }
              : b
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'cancel', `Cancelled ${booking.refId}: ${reason}`, id, booking.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      markNoShowBooking: (id) => {
        const s = get();
        const booking = s.bookings.find((b) => b.id === id);
        if (!booking) return { ok: false, error: 'Booking not found.' };
        if (booking.visitStatus === 'completed' || booking.visitStatus === 'cancelled') {
          return { ok: false, error: `Cannot mark a ${booking.visitStatus} booking as no-show.` };
        }
        const now = new Date().toISOString();
        let nextPackages = s.packages;
        let nextLedger = s.packageLedger;
        let deducted = booking.packageDeducted;
        let extraMsg = '';

        if (booking.packageId && !booking.packageDeducted && s.settings.noShowDeductionPolicy === 'no_show_deduct') {
          const pkg = s.packages.find((p) => p.id === booking.packageId);
          if (pkg && pkg.status === 'active' && getPackageRemaining(pkg) > 0) {
            const newUsed = pkg.usedSessions + 1;
            nextPackages = s.packages.map((p) =>
              p.id === pkg.id
                ? { ...p, usedSessions: newUsed, status: newUsed >= p.purchasedSessions ? 'completed' : p.status, updatedAt: now }
                : p
            );
            nextLedger = [
              {
                id: generateId('ldg'),
                packageId: pkg.id,
                bookingId: booking.id,
                type: 'redemption',
                delta: -1,
                reason: `No-show deduction policy on ${booking.refId}`,
                performedBy: getRoleLabel(s.activeRole),
                timestamp: now,
              },
              ...s.packageLedger,
            ];
            deducted = true;
            extraMsg = ` Applied no-show deduction on ${pkg.refId}.`;
          }
        }

        set({
          bookings: s.bookings.map((b) =>
            b.id === id ? { ...b, attendance: 'no_show', visitStatus: 'no_show', packageDeducted: deducted, updatedAt: now } : b
          ),
          packages: nextPackages,
          packageLedger: nextLedger,
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Bookings', 'no_show', `Marked ${booking.refId} as no-show.${extraMsg}`, id, booking.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- SESSION DOCUMENTATION ---
      createSessionDoc: (input) => {
        const s = get();
        const booking = s.bookings.find((b) => b.id === input.bookingId);
        if (!booking) return { ok: false, error: 'Linked visit not found.' };
        const now = new Date().toISOString();
        const refId = nextRefId(s.settings.numberingPrefixes.session, s.sessions.map((d) => d.refId));
        const record: SessionDocRecord = {
          ...input,
          id: generateId('doc'),
          refId,
          revisions: [
            {
              timestamp: now,
              author: getRoleLabel(s.activeRole),
              summary: 'Initial observation recorded',
              snapshotNotes: input.notes,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        set({
          sessions: [record, ...s.sessions],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Sessions', 'create', `Created session record ${refId} for visit ${booking.refId}.`, record.id, refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateSessionDoc: (id, patch, summary) => {
        const s = get();
        const existing = s.sessions.find((d) => d.id === id);
        if (!existing) return { ok: false, error: 'Session record not found.' };
        const now = new Date().toISOString();
        const revision = {
          timestamp: now,
          author: getRoleLabel(s.activeRole),
          summary: summary || 'Updated observation record',
          snapshotNotes: patch.notes ?? existing.notes,
        };
        set({
          sessions: s.sessions.map((d) =>
            d.id === id ? { ...d, ...patch, revisions: [revision, ...d.revisions], updatedAt: now } : d
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Sessions', 'update', `Updated session record ${existing.refId}: ${revision.summary}`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      reviewSessionDoc: (id, status, comment) => {
        const s = get();
        const existing = s.sessions.find((d) => d.id === id);
        if (!existing) return { ok: false, error: 'Session record not found.' };
        const now = new Date().toISOString();
        const revision = {
          timestamp: now,
          author: getRoleLabel(s.activeRole),
          summary: `Review status changed to ${status}${comment ? ` — ${comment}` : ''}`,
          snapshotNotes: existing.notes,
        };
        set({
          sessions: s.sessions.map((d) =>
            d.id === id
              ? { ...d, reviewStatus: status, reviewComment: comment ?? d.reviewComment, revisions: [revision, ...d.revisions], updatedAt: now }
              : d
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Sessions', 'review', `Set ${existing.refId} status to ${status}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- PACKAGES & WALLETS ---
      createPackage: (input, autoCreateInvoice = true) => {
        const s = get();
        const client = s.clients.find((c) => c.id === input.clientId);
        if (!client) return { ok: false, error: 'Client not found.' };
        const now = new Date().toISOString();
        const refId = nextRefId(s.settings.numberingPrefixes.package, s.packages.map((p) => p.refId));
        const pkg: PackageRecord = {
          id: generateId('pkg'),
          refId,
          clientId: input.clientId,
          planName: input.planName,
          purchasedSessions: input.purchasedSessions,
          usedSessions: 0,
          startDate: input.startDate,
          endDate: input.endDate,
          renewalDate: input.renewalDate,
          feeInr: roundCurrency(input.feeInr),
          freezeNote: input.freezeNote,
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        const purchaseEntry: PackageLedgerEntry = {
          id: generateId('ldg'),
          packageId: pkg.id,
          type: 'purchase',
          delta: input.purchasedSessions,
          reason: `Initial purchase (${refId})`,
          performedBy: getRoleLabel(s.activeRole),
          timestamp: now,
        };

        let nextInvoices = s.invoices;
        if (autoCreateInvoice && pkg.feeInr > 0) {
          const invRef = nextRefId(s.settings.numberingPrefixes.invoice, s.invoices.map((i) => i.refId));
          const inv: InvoiceRecord = {
            id: generateId('inv'),
            refId: invRef,
            clientId: pkg.clientId,
            sourceType: 'package',
            packageId: pkg.id,
            description: `${pkg.planName} (${refId})`,
            chargeInr: pkg.feeInr,
            discountInr: 0,
            netChargeInr: pkg.feeInr,
            paidInr: 0,
            balanceInr: pkg.feeInr,
            status: 'issued',
            issueDate: todayIsoDate(),
            dueDate: pkg.startDate,
            assignedStaff: getRoleLabel(s.activeRole),
            notes: 'Auto-generated from package enrollment.',
            payments: [],
            createdAt: now,
            updatedAt: now,
          };
          nextInvoices = [inv, ...s.invoices];
        }

        set({
          packages: [pkg, ...s.packages],
          packageLedger: [purchaseEntry, ...s.packageLedger],
          invoices: nextInvoices,
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Packages', 'create', `Created ${pkg.planName} (${refId}) for ${client.alias}.`, pkg.id, refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: pkg };
      },

      updatePackage: (id, patch) => {
        const s = get();
        const existing = s.packages.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Package not found.' };
        const now = new Date().toISOString();
        set({
          packages: s.packages.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now } : p)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Packages', 'update', `Updated package ${existing.refId}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      toggleFreezePackage: (id, freeze, note) => {
        const s = get();
        const existing = s.packages.find((p) => p.id === id);
        if (!existing) return { ok: false, error: 'Package not found.' };
        const now = new Date().toISOString();
        set({
          packages: s.packages.map((p) =>
            p.id === id
              ? { ...p, status: freeze ? 'frozen' : getPackageRemaining(p) > 0 ? 'active' : 'completed', freezeNote: note ?? p.freezeNote, updatedAt: now }
              : p
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Packages', freeze ? 'freeze' : 'unfreeze', `${freeze ? 'Froze' : 'Unfroze'} package ${existing.refId}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      reversePackageRedemption: (packageId, bookingId, reason) => {
        const s = get();
        const pkg = s.packages.find((p) => p.id === packageId);
        if (!pkg) return { ok: false, error: 'Package not found.' };
        if (pkg.usedSessions <= 0) return { ok: false, error: 'No redeemed sessions available to reverse.' };
        if (!reason.trim()) return { ok: false, error: 'A reversal reason is required for audit compliance.' };

        const now = new Date().toISOString();
        const newUsed = Math.max(0, pkg.usedSessions - 1);
        const reversalEntry: PackageLedgerEntry = {
          id: generateId('ldg'),
          packageId,
          bookingId,
          type: 'reversal',
          delta: 1,
          reason: `Audited reversal: ${reason.trim()}`,
          performedBy: getRoleLabel(s.activeRole),
          timestamp: now,
        };

        set({
          packages: s.packages.map((p) =>
            p.id === packageId
              ? { ...p, usedSessions: newUsed, status: p.status === 'completed' ? 'active' : p.status, updatedAt: now }
              : p
          ),
          packageLedger: [reversalEntry, ...s.packageLedger],
          bookings: bookingId
            ? s.bookings.map((b) => (b.id === bookingId ? { ...b, packageDeducted: false, updatedAt: now } : b))
            : s.bookings,
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Packages', 'reversal', `Reversed 1 redeemed session on ${pkg.refId}: ${reason.trim()}`, pkg.id, pkg.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- BILLING & FOLLOW-UP ---
      createInvoice: (input) => {
        const s = get();
        const client = s.clients.find((c) => c.id === input.clientId);
        if (!client) return { ok: false, error: 'Client not found.' };
        const now = new Date().toISOString();
        const refId = nextRefId(s.settings.numberingPrefixes.invoice, s.invoices.map((i) => i.refId));
        const net = roundCurrency(Math.max(0, input.chargeInr - input.discountInr));
        const inv: InvoiceRecord = {
          id: generateId('inv'),
          refId,
          clientId: input.clientId,
          sourceType: input.sourceType,
          bookingId: input.bookingId,
          packageId: input.packageId,
          description: input.description,
          chargeInr: roundCurrency(input.chargeInr),
          discountInr: roundCurrency(input.discountInr),
          netChargeInr: net,
          paidInr: 0,
          balanceInr: net,
          status: input.status ?? 'issued',
          issueDate: input.issueDate,
          dueDate: input.dueDate,
          reminderDate: input.reminderDate,
          assignedStaff: input.assignedStaff,
          notes: input.notes,
          payments: [],
          createdAt: now,
          updatedAt: now,
        };
        set({
          invoices: [inv, ...s.invoices],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Billing', 'create', `Created demo invoice ${refId} (₹${net}) for ${client.alias}.`, inv.id, refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: inv };
      },

      postPayment: (invoiceId, payment) => {
        const s = get();
        const inv = s.invoices.find((i) => i.id === invoiceId);
        if (!inv) return { ok: false, error: 'Invoice not found.' };
        if (inv.status === 'voided' || inv.status === 'reversed') {
          return { ok: false, error: `Cannot post payment to a ${inv.status} invoice.` };
        }
        if (payment.amountInr <= 0) return { ok: false, error: 'Payment amount must be positive.' };
        if (payment.amountInr > inv.balanceInr + 0.01) {
          return { ok: false, error: `Amount exceeds remaining balance (₹${inv.balanceInr}).` };
        }

        const now = new Date().toISOString();
        const newEntry = {
          id: generateId('pay'),
          amountInr: roundCurrency(payment.amountInr),
          method: payment.method,
          reference: payment.reference.trim() || `DEMO-${Date.now().toString().slice(-5)}`,
          date: payment.date,
          recordedBy: getRoleLabel(s.activeRole),
          reversed: false,
        };
        const payments = [...inv.payments, newEntry];
        const calc = recalculateInvoice({ ...inv, payments, status: inv.status === 'draft' ? 'issued' : inv.status });

        set({
          invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, payments, ...calc, updatedAt: now } : i)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Billing', 'payment', `Recorded ${payment.method} ₹${newEntry.amountInr} on ${inv.refId}.`, inv.id, inv.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      reversePayment: (invoiceId, paymentId, reason) => {
        const s = get();
        const inv = s.invoices.find((i) => i.id === invoiceId);
        if (!inv) return { ok: false, error: 'Invoice not found.' };
        if (!reason.trim()) return { ok: false, error: 'Reason required for payment reversal.' };
        const now = new Date().toISOString();
        const payments = inv.payments.map((p) =>
          p.id === paymentId ? { ...p, reversed: true, reversalReason: reason.trim() } : p
        );
        const calc = recalculateInvoice({ ...inv, payments, status: 'issued' });
        set({
          invoices: s.invoices.map((i) => (i.id === invoiceId ? { ...i, payments, ...calc, updatedAt: now } : i)),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Billing', 'reversal', `Reversed payment on ${inv.refId}: ${reason.trim()}`, inv.id, inv.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      voidInvoice: (invoiceId, reason) => {
        const s = get();
        const inv = s.invoices.find((i) => i.id === invoiceId);
        if (!inv) return { ok: false, error: 'Invoice not found.' };
        const now = new Date().toISOString();
        set({
          invoices: s.invoices.map((i) =>
            i.id === invoiceId
              ? { ...i, status: 'voided', notes: `${i.notes ? i.notes + ' | ' : ''}Voided: ${reason}`, updatedAt: now }
              : i
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Billing', 'void', `Voided invoice ${inv.refId}: ${reason}`, inv.id, inv.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      createFollowUp: (input) => {
        const s = get();
        const now = new Date().toISOString();
        const refId = nextRefId(s.settings.numberingPrefixes.followUp, s.followUps.map((f) => f.refId));
        const record: FollowUpRecord = { ...input, id: generateId('fup'), refId, createdAt: now };
        set({
          followUps: [record, ...s.followUps],
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Follow-up', 'create', `Created follow-up ${refId}: ${input.note.slice(0, 60)}`, record.id, refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true, data: record };
      },

      updateFollowUpStatus: (id, status) => {
        const s = get();
        const existing = s.followUps.find((f) => f.id === id);
        if (!existing) return { ok: false, error: 'Follow-up item not found.' };
        const now = new Date().toISOString();
        set({
          followUps: s.followUps.map((f) =>
            f.id === id ? { ...f, status, completedAt: status === 'completed' ? now : undefined } : f
          ),
          lastSavedAt: now,
          activities: [
            makeActivity(s.activeRole, 'Follow-up', status, `Marked follow-up ${existing.refId} as ${status}.`, id, existing.refId),
            ...s.activities.slice(0, 199),
          ],
        });
        return { ok: true };
      },

      // --- BACKUP / RESTORE / RESET ---
      exportBackupJson: () => {
        const s = get();
        const snapshot: PhysioTrackDataState = {
          schemaVersion: SCHEMA_VERSION,
          activeRole: s.activeRole,
          clients: s.clients,
          therapists: s.therapists,
          services: s.services,
          bookings: s.bookings,
          sessions: s.sessions,
          packages: s.packages,
          packageLedger: s.packageLedger,
          invoices: s.invoices,
          followUps: s.followUps,
          activities: s.activities,
          settings: s.settings,
          lastSavedAt: new Date().toISOString(),
        };
        return JSON.stringify(snapshot, null, 2);
      },

      importBackupJson: (rawJson) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(rawJson);
        } catch {
          return { ok: false, error: 'File is not valid JSON. Existing data was not modified.' };
        }
        const validated = backupStateSchema.safeParse(parsed);
        if (!validated.success) {
          const msg = validated.error.issues[0]?.message ?? 'Schema mismatch';
          return { ok: false, error: `Invalid backup schema: ${msg}. Existing data was preserved.` };
        }
        const integrityErrors = validateBackupIntegrity(validated.data);
        if (integrityErrors.length > 0) {
          return {
            ok: false,
            error: `Integrity check failed (${integrityErrors[0]}). Restore aborted; existing data preserved.`,
          };
        }
        const restored = parsed as PhysioTrackDataState;
        set({
          ...restored,
          lastSavedAt: new Date().toISOString(),
          activities: [
            makeActivity(restored.activeRole, 'Settings', 'restore_backup', `Restored backup (${restored.clients.length} clients, ${restored.bookings.length} bookings).`),
            ...(restored.activities ?? []).slice(0, 199),
          ],
        });
        return {
          ok: true,
          data: {
            summary: `Restored ${restored.clients.length} clients, ${restored.bookings.length} bookings, ${restored.packages.length} packages, ${restored.invoices.length} invoices.`,
          },
        };
      },

      resetDemoData: () => {
        const fresh = createSeedState();
        set({
          ...fresh,
          activities: [
            makeActivity('centre_manager', 'Settings', 'reset', 'Reset all workspace data to initial synthetic demo seed.'),
            ...fresh.activities,
          ],
        });
      },
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      version: SCHEMA_VERSION,
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        activeRole: state.activeRole,
        clients: state.clients,
        therapists: state.therapists,
        services: state.services,
        bookings: state.bookings,
        sessions: state.sessions,
        packages: state.packages,
        packageLedger: state.packageLedger,
        invoices: state.invoices,
        followUps: state.followUps,
        activities: state.activities,
        settings: state.settings,
        lastSavedAt: state.lastSavedAt,
      }),
    }
  )
);
