export type RoleId = 'centre_manager' | 'physiotherapist' | 'receptionist' | 'billing_user';

export interface RoleDefinition {
  id: RoleId;
  label: string;
  description: string;
  permissions: {
    clients: { read: boolean; create: boolean; update: boolean; archive: boolean };
    therapists: { read: boolean; create: boolean; update: boolean; archive: boolean };
    bookings: { read: boolean; create: boolean; update: boolean; checkIn: boolean; complete: boolean; cancel: boolean };
    sessions: { read: boolean; create: boolean; update: boolean; review: boolean; approve: boolean };
    packages: { read: boolean; create: boolean; update: boolean; redeem: boolean; reverse: boolean; freeze: boolean };
    billing: { read: boolean; create: boolean; update: boolean; postPayment: boolean; reverse: boolean; export: boolean };
    reports: { read: boolean; export: boolean };
    settings: { read: boolean; update: boolean; resetData: boolean; backupRestore: boolean };
  };
}

export type ClientStatus = 'active' | 'pending_review' | 'inactive' | 'archived';

export interface ClientRecord {
  id: string;
  refId: string;
  alias: string;
  contactLabel: string;
  contactValue: string;
  referralLabel: string;
  statedConcernNote: string;
  consentRecord: string;
  consentRef: string;
  preferredTime: string;
  branch: string;
  status: ClientStatus;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export type TherapistStatus = 'active' | 'on_leave' | 'archived';
export type ShiftType = 'Morning' | 'Afternoon' | 'Full Day' | 'Weekend';

export interface TherapistRecord {
  id: string;
  refId: string;
  alias: string;
  roleSpecialtyLabel: string;
  shift: ShiftType;
  shiftStart: string; // HH:mm
  shiftEnd: string;   // HH:mm
  workingDays: number[]; // 0 = Sun ... 6 = Sat
  serviceIds: string[];
  maxDailySessions: number;
  branch: string;
  status: TherapistStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceRecord {
  id: string;
  refId: string;
  code: string;
  name: string;
  category: string;
  durationMinutes: number;
  priceInr: number;
  packageEligible: boolean;
  description: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'pending' | 'present' | 'late' | 'no_show' | 'cancelled';
export type VisitStatus = 'scheduled' | 'checked_in' | 'in_session' | 'completed' | 'cancelled' | 'no_show';
export type DeductionPolicy = 'deduct_on_complete' | 'late_deduct' | 'no_show_deduct' | 'waived';

export interface BookingRecord {
  id: string;
  refId: string;
  clientId: string;
  serviceId: string;
  therapistId: string;
  packageId?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  durationMinutes: number;
  servicePriceSnapshot: number;
  serviceNameSnapshot: string;
  attendance: AttendanceStatus;
  visitStatus: VisitStatus;
  deductionPolicy: DeductionPolicy;
  packageDeducted: boolean;
  notes: string;
  branch: string;
  checkedInAt?: string;
  completedAt?: string;
  cancelledReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ObservedMetric {
  label: string;
  value: number;
  unit: string;
  targetRef?: number;
}

export interface SessionRevision {
  timestamp: string;
  author: string;
  summary: string;
  snapshotNotes: string;
}

export type NarrativeProgress = 'initial_entry' | 'steady' | 'improved' | 'needs_review';
export type SessionReviewStatus = 'draft' | 'submitted' | 'approved' | 'revision_requested' | 'archived';

export interface SessionDocRecord {
  id: string;
  refId: string;
  bookingId: string;
  clientId: string;
  therapistId: string;
  sessionDate: string; // YYYY-MM-DD
  notes: string;
  observedMetrics: ObservedMetric[];
  primaryUnit: string;
  narrativeProgress: NarrativeProgress;
  nextReviewDate?: string;
  reviewerId?: string;
  reviewStatus: SessionReviewStatus;
  reviewComment?: string;
  revisions: SessionRevision[];
  createdAt: string;
  updatedAt: string;
}

export type PackageStatus = 'active' | 'frozen' | 'completed' | 'expired' | 'cancelled' | 'archived';

export interface PackageRecord {
  id: string;
  refId: string;
  clientId: string;
  planName: string;
  purchasedSessions: number;
  usedSessions: number;
  startDate: string;
  endDate: string;
  renewalDate?: string;
  feeInr: number;
  freezeNote?: string;
  status: PackageStatus;
  createdAt: string;
  updatedAt: string;
}

export type LedgerEntryType = 'purchase' | 'redemption' | 'reversal' | 'adjustment';

export interface PackageLedgerEntry {
  id: string;
  packageId: string;
  bookingId?: string;
  type: LedgerEntryType;
  delta: number; // +N purchase/reversal, -1 redemption
  reason: string;
  performedBy: string;
  timestamp: string;
}

export type InvoiceStatus = 'draft' | 'issued' | 'partial' | 'paid' | 'overdue' | 'voided' | 'reversed';
export type PaymentMethodDemo = 'Cash (Demo)' | 'UPI (Demo)' | 'Card (Demo)' | 'Bank Transfer (Demo)';

export interface PaymentEntry {
  id: string;
  amountInr: number;
  method: PaymentMethodDemo;
  reference: string;
  date: string; // YYYY-MM-DD
  recordedBy: string;
  reversed: boolean;
  reversalReason?: string;
}

export interface InvoiceRecord {
  id: string;
  refId: string;
  clientId: string;
  sourceType: 'booking' | 'package' | 'manual';
  bookingId?: string;
  packageId?: string;
  description: string;
  chargeInr: number;
  discountInr: number;
  netChargeInr: number;
  paidInr: number;
  balanceInr: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  reminderDate?: string;
  assignedStaff: string;
  notes: string;
  payments: PaymentEntry[];
  createdAt: string;
  updatedAt: string;
}

export type FollowUpType = 'attendance_check' | 'payment_reminder' | 'renewal_check' | 'progress_review';
export type FollowUpStatus = 'open' | 'completed' | 'dismissed';

export interface FollowUpRecord {
  id: string;
  refId: string;
  clientId: string;
  bookingId?: string;
  invoiceId?: string;
  sessionId?: string;
  type: FollowUpType;
  dueDate: string;
  assignedStaff: string;
  note: string;
  status: FollowUpStatus;
  createdAt: string;
  completedAt?: string;
}

export interface ActivityLog {
  id: string;
  timestamp: string;
  actor: string;
  role: RoleId;
  module: string;
  action: string;
  entityId?: string;
  entityRef?: string;
  summary: string;
}

export interface AppSettings {
  companyName: string;
  productName: string;
  tagline: string;
  centreName: string;
  address: string;
  phoneDemo: string;
  emailDemo: string;
  website: string;
  branches: string[];
  currency: 'INR';
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  workingHoursStart: string;
  workingHoursEnd: string;
  defaultSlotDuration: number;
  lateDeductionPolicy: DeductionPolicy;
  noShowDeductionPolicy: DeductionPolicy;
  numberingPrefixes: {
    client: string;
    therapist: string;
    service: string;
    booking: string;
    session: string;
    package: string;
    invoice: string;
    followUp: string;
  };
  dictionaries: {
    contactLabels: string[];
    referralLabels: string[];
    specialtyLabels: string[];
    metricUnits: string[];
    serviceCategories: string[];
  };
  printFooter: string;
  showDemoWatermark: boolean;
  notificationsEnabled: boolean;
  reminderLeadDays: number;
  theme: 'light' | 'dark' | 'system';
}

export interface PhysioTrackDataState {
  schemaVersion: number;
  activeRole: RoleId;
  clients: ClientRecord[];
  therapists: TherapistRecord[];
  services: ServiceRecord[];
  bookings: BookingRecord[];
  sessions: SessionDocRecord[];
  packages: PackageRecord[];
  packageLedger: PackageLedgerEntry[];
  invoices: InvoiceRecord[];
  followUps: FollowUpRecord[];
  activities: ActivityLog[];
  settings: AppSettings;
  lastSavedAt: string;
}
