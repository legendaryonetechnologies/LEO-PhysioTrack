import { z } from 'zod';

export const clientSchema = z.object({
  refId: z.string().trim().min(3, 'Reference ID is required'),
  alias: z.string().trim().min(2, 'Fictional client alias is required').max(80),
  contactLabel: z.string().trim().min(1, 'Contact label is required'),
  contactValue: z.string().trim().min(4, 'Demo contact value is required'),
  referralLabel: z.string().trim().min(1, 'Referral label is required'),
  statedConcernNote: z.string().trim().min(3, 'Add a brief administrative concern note').max(500),
  consentRecord: z.string().trim().min(1, 'Consent status is required'),
  consentRef: z.string().trim().max(40),
  preferredTime: z.string().trim().min(1, 'Preferred time is required'),
  branch: z.string().trim().min(1, 'Branch is required'),
  status: z.enum(['active', 'pending_review', 'inactive', 'archived']),
});

export const therapistSchema = z.object({
  refId: z.string().trim().min(3, 'Reference ID is required'),
  alias: z.string().trim().min(2, 'Therapist alias is required').max(80),
  roleSpecialtyLabel: z.string().trim().min(1, 'Role/specialty label is required'),
  shift: z.enum(['Morning', 'Afternoon', 'Full Day', 'Weekend']),
  shiftStart: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  shiftEnd: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
  workingDays: z.array(z.number().min(0).max(6)).min(1, 'Select at least one working day'),
  serviceIds: z.array(z.string()).min(1, 'Assign at least one service'),
  maxDailySessions: z.number().int().min(1, 'Minimum 1 session').max(24, 'Maximum 24 sessions'),
  branch: z.string().trim().min(1, 'Branch is required'),
  status: z.enum(['active', 'on_leave', 'archived']),
});

export const serviceSchema = z.object({
  refId: z.string().trim().min(3, 'Reference ID is required'),
  code: z.string().trim().min(2, 'Service code is required').max(20),
  name: z.string().trim().min(2, 'Service name is required').max(100),
  category: z.string().trim().min(1, 'Category is required'),
  durationMinutes: z.number().int().min(15, 'Min 15 mins').max(180, 'Max 180 mins'),
  priceInr: z.number().min(0, 'Price cannot be negative').max(100000),
  packageEligible: z.boolean(),
  description: z.string().trim().max(400),
  status: z.enum(['active', 'archived']),
});

export const bookingSchema = z.object({
  clientId: z.string().min(1, 'Select a client'),
  serviceId: z.string().min(1, 'Select a service'),
  therapistId: z.string().min(1, 'Select a therapist'),
  packageId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a valid date'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Select a valid start time'),
  durationMinutes: z.number().int().min(15).max(180),
  deductionPolicy: z.enum(['deduct_on_complete', 'late_deduct', 'no_show_deduct', 'waived']),
  notes: z.string().max(400),
  branch: z.string().min(1, 'Branch is required'),
});

export const sessionDocSchema = z.object({
  bookingId: z.string().min(1, 'Select a linked visit'),
  notes: z.string().trim().min(5, 'Enter fictional session observation notes').max(2000),
  primaryUnit: z.string().trim().min(1, 'Select primary unit'),
  narrativeProgress: z.enum(['initial_entry', 'steady', 'improved', 'needs_review']),
  nextReviewDate: z.string().optional(),
  reviewerId: z.string().optional(),
  observedMetrics: z.array(
    z.object({
      label: z.string().trim().min(1, 'Metric label required'),
      value: z.number().finite(),
      unit: z.string().trim().min(1, 'Unit required'),
      targetRef: z.number().finite().optional(),
    })
  ),
});

export const packageSchema = z.object({
  clientId: z.string().min(1, 'Select a client'),
  planName: z.string().trim().min(2, 'Plan name is required').max(100),
  purchasedSessions: z.number().int().min(1, 'At least 1 session').max(100, 'Max 100 sessions'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid start date required'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid end date required'),
  renewalDate: z.string().optional(),
  feeInr: z.number().min(0, 'Fee cannot be negative').max(500000),
  freezeNote: z.string().max(300).optional(),
}).refine((data) => data.endDate >= data.startDate, {
  message: 'End date must be on or after start date',
  path: ['endDate'],
});

export const invoiceSchema = z.object({
  clientId: z.string().min(1, 'Select a client'),
  sourceType: z.enum(['booking', 'package', 'manual']),
  bookingId: z.string().optional(),
  packageId: z.string().optional(),
  description: z.string().trim().min(3, 'Description is required').max(200),
  chargeInr: z.number().min(0, 'Charge cannot be negative').max(500000),
  discountInr: z.number().min(0, 'Discount cannot be negative').max(500000),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid issue date required'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Valid due date required'),
  reminderDate: z.string().optional(),
  assignedStaff: z.string().trim().min(1, 'Assigned staff required'),
  notes: z.string().max(400),
}).refine((d) => d.discountInr <= d.chargeInr, {
  message: 'Discount cannot exceed charge amount',
  path: ['discountInr'],
});

export const backupStateSchema = z.object({
  schemaVersion: z.number().int().min(1),
  activeRole: z.enum(['centre_manager', 'physiotherapist', 'receptionist', 'billing_user']),
  clients: z.array(z.object({ id: z.string(), refId: z.string(), alias: z.string() }).passthrough()),
  therapists: z.array(z.object({ id: z.string(), refId: z.string(), alias: z.string() }).passthrough()),
  services: z.array(z.object({ id: z.string(), refId: z.string(), code: z.string() }).passthrough()),
  bookings: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string(), therapistId: z.string(), serviceId: z.string() }).passthrough()),
  sessions: z.array(z.object({ id: z.string(), refId: z.string(), bookingId: z.string(), clientId: z.string() }).passthrough()),
  packages: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string(), purchasedSessions: z.number() }).passthrough()),
  packageLedger: z.array(z.object({ id: z.string(), packageId: z.string(), type: z.string(), delta: z.number() }).passthrough()),
  invoices: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  followUps: z.array(z.object({ id: z.string(), refId: z.string(), clientId: z.string() }).passthrough()),
  activities: z.array(z.object({ id: z.string(), timestamp: z.string(), summary: z.string() }).passthrough()),
  settings: z.object({ productName: z.string(), companyName: z.string() }).passthrough(),
  lastSavedAt: z.string(),
});

export function validateBackupIntegrity(data: z.infer<typeof backupStateSchema>): string[] {
  const errors: string[] = [];
  const clientIds = new Set(data.clients.map((c) => c.id));
  const therapistIds = new Set(data.therapists.map((t) => t.id));
  const serviceIds = new Set(data.services.map((s) => s.id));
  const packageIds = new Set(data.packages.map((p) => p.id));

  for (const b of data.bookings) {
    if (!clientIds.has(b.clientId)) errors.push(`Booking ${b.refId} links to missing client ID ${b.clientId}`);
    if (!therapistIds.has(b.therapistId)) errors.push(`Booking ${b.refId} links to missing therapist ID ${b.therapistId}`);
    if (!serviceIds.has(b.serviceId)) errors.push(`Booking ${b.refId} links to missing service ID ${b.serviceId}`);
  }
  for (const p of data.packages) {
    if (!clientIds.has(p.clientId)) errors.push(`Package ${p.refId} links to missing client ID ${p.clientId}`);
  }
  for (const l of data.packageLedger) {
    if (!packageIds.has(l.packageId)) errors.push(`Ledger entry ${l.id} links to missing package ID ${l.packageId}`);
  }
  for (const inv of data.invoices) {
    if (!clientIds.has(inv.clientId)) errors.push(`Invoice ${inv.refId} links to missing client ID ${inv.clientId}`);
  }
  return errors.slice(0, 12);
}
