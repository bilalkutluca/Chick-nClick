import { describe, expect, it } from 'vitest';
import {
  GUEST_RETENTION_DAYS,
  GUEST_RETENTION_MS,
  guestCleanupCutoff,
  isGuestExpired,
} from '../src/guests.ts';

const DAY = 24 * 60 * 60 * 1000;

describe('guest cleanup (§6.1-6)', () => {
  it('keeps guests for 90 days', () => {
    expect(GUEST_RETENTION_DAYS).toBe(90);
    expect(GUEST_RETENTION_MS).toBe(90 * DAY);
  });

  it('deletes a guest unseen for more than 90 days, not one seen exactly 90 days ago', () => {
    const now = Date.UTC(2026, 10, 19);
    expect(guestCleanupCutoff(now)).toBe(now - 90 * DAY);
    expect(isGuestExpired(now - 90 * DAY - 1, now)).toBe(true);
    expect(isGuestExpired(now - 90 * DAY, now)).toBe(false);
    expect(isGuestExpired(now - DAY, now)).toBe(false);
  });

  it('rejects a time that is not a number', () => {
    expect(() => guestCleanupCutoff(Number.NaN)).toThrow(RangeError);
  });
});
