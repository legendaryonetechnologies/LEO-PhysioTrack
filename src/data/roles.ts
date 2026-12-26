import type { RoleDefinition, RoleId } from '../types/domain';

export const ROLES: Record<RoleId, RoleDefinition> = {
  centre_manager: {
    id: 'centre_manager',
    label: 'Centre Manager',
    description: 'Full administrative demo access across all modules, approvals, reports, and settings.',
    permissions: {
      clients: { read: true, create: true, update: true, archive: true },
      therapists: { read: true, create: true, update: true, archive: true },
      bookings: { read: true, create: true, update: true, checkIn: true, complete: true, cancel: true },
      sessions: { read: true, create: true, update: true, review: true, approve: true },
      packages: { read: true, create: true, update: true, redeem: true, reverse: true, freeze: true },
      billing: { read: true, create: true, update: true, postPayment: true, reverse: true, export: true },
      reports: { read: true, export: true },
      settings: { read: true, update: true, resetData: true, backupRestore: true },
    },
  },
  physiotherapist: {
    id: 'physiotherapist',
    label: 'Physiotherapist (Demo)',
    description: 'Views assigned clients & schedules, records attendance and fictional session observations.',
    permissions: {
      clients: { read: true, create: false, update: false, archive: false },
      therapists: { read: true, create: false, update: false, archive: false },
      bookings: { read: true, create: false, update: true, checkIn: true, complete: true, cancel: false },
      sessions: { read: true, create: true, update: true, review: true, approve: false },
      packages: { read: true, create: false, update: false, redeem: true, reverse: false, freeze: false },
      billing: { read: false, create: false, update: false, postPayment: false, reverse: false, export: false },
      reports: { read: true, export: false },
      settings: { read: true, update: false, resetData: false, backupRestore: false },
    },
  },
  receptionist: {
    id: 'receptionist',
    label: 'Receptionist',
    description: 'Manages client registry, bookings, check-ins, follow-up queue, and package enrollments.',
    permissions: {
      clients: { read: true, create: true, update: true, archive: false },
      therapists: { read: true, create: false, update: false, archive: false },
      bookings: { read: true, create: true, update: true, checkIn: true, complete: false, cancel: true },
      sessions: { read: true, create: false, update: false, review: false, approve: false },
      packages: { read: true, create: true, update: true, redeem: false, reverse: false, freeze: true },
      billing: { read: true, create: true, update: false, postPayment: true, reverse: false, export: false },
      reports: { read: true, export: false },
      settings: { read: true, update: false, resetData: false, backupRestore: false },
    },
  },
  billing_user: {
    id: 'billing_user',
    label: 'Billing User',
    description: 'Handles fictional receipts, invoices, payment entries, reversals, and financial reports.',
    permissions: {
      clients: { read: true, create: false, update: false, archive: false },
      therapists: { read: true, create: false, update: false, archive: false },
      bookings: { read: true, create: false, update: false, checkIn: false, complete: false, cancel: false },
      sessions: { read: false, create: false, update: false, review: false, approve: false },
      packages: { read: true, create: true, update: false, redeem: false, reverse: true, freeze: false },
      billing: { read: true, create: true, update: true, postPayment: true, reverse: true, export: true },
      reports: { read: true, export: true },
      settings: { read: true, update: false, resetData: false, backupRestore: false },
    },
  },
};

export const ROLE_LIST: RoleDefinition[] = Object.values(ROLES);

export function getRoleLabel(role: RoleId): string {
  return ROLES[role]?.label ?? 'Demo User';
}
