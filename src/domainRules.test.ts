import { describe, expect, it } from 'vitest';
import {
  findBookingConflict,
  getPackageRemaining,
  recalculateInvoice,
  timeRangesOverlap,
} from './utils/domainRules';
import { createSeedState } from './data/seedData';
import { backupStateSchema, validateBackupIntegrity } from './utils/validation';

describe('LEO PhysioTrack domain rules', () => {
  it('detects overlapping time slots accurately', () => {
    expect(timeRangesOverlap('10:00', 45, '10:30', 30)).toBe(true);
    expect(timeRangesOverlap('10:00', 45, '10:45', 30)).toBe(false);
    expect(timeRangesOverlap('09:00', 60, '08:00', 60)).toBe(false);
  });

  it('blocks double-booking for the same therapist while ignoring cancelled bookings', () => {
    const seed = createSeedState();
    const activeBooking = seed.bookings.find((b) => b.visitStatus === 'scheduled')!;
    const conflict = findBookingConflict(seed.bookings, {
      therapistId: activeBooking.therapistId,
      clientId: 'clt_999',
      date: activeBooking.date,
      startTime: activeBooking.startTime,
      durationMinutes: 30,
    });
    expect(conflict.conflict).toBe(true);

    const cancelled = seed.bookings.find((b) => b.visitStatus === 'cancelled')!;
    const noConflict = findBookingConflict(seed.bookings, {
      therapistId: cancelled.therapistId,
      clientId: 'clt_999',
      date: cancelled.date,
      startTime: cancelled.startTime,
      durationMinutes: 30,
    });
    expect(noConflict.conflict).toBe(false);
  });

  it('computes package remaining balances cleanly without negatives', () => {
    const seed = createSeedState();
    expect(getPackageRemaining(seed.packages[0])).toBe(7); // 10 - 3
    expect(getPackageRemaining({ ...seed.packages[0], usedSessions: 99 })).toBe(0);
  });

  it('recalculates invoice net charge, paid, balance, and status accurately', () => {
    const res = recalculateInvoice(
      {
        chargeInr: 5600,
        discountInr: 200,
        dueDate: '2026-12-30',
        status: 'issued',
        payments: [
          { id: 'p1', amountInr: 3000, method: 'UPI (Demo)', reference: 'A', date: '2026-12-20', recordedBy: 'Demo', reversed: false },
          { id: 'p2', amountInr: 500, method: 'Cash (Demo)', reference: 'B', date: '2026-12-21', recordedBy: 'Demo', reversed: true },
        ],
      },
      '2026-12-26'
    );
    expect(res.netChargeInr).toBe(5400);
    expect(res.paidInr).toBe(3000);
    expect(res.balanceInr).toBe(2400);
    expect(res.status).toBe('partial');
  });

  it('validates seed state backup schema and foreign key integrity', () => {
    const seed = createSeedState();
    const parsed = backupStateSchema.safeParse(seed);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(validateBackupIntegrity(parsed.data)).toEqual([]);
    }
  });
});
