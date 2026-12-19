// Guest accounts that are not opened for 90 days are deleted (GDD §6.1-6). The reminder in the game (§6.1-4) and the
// cleanup job on the server both read the number from here.

export const GUEST_RETENTION_DAYS = 90;
export const GUEST_RETENTION_MS = GUEST_RETENTION_DAYS * 24 * 60 * 60 * 1000;

/** Guests last seen before this moment (ms) are deleted; `now` is the server's clock. */
export function guestCleanupCutoff(now: number): number {
  if (!Number.isFinite(now)) throw new RangeError(`now must be a finite time, got ${now}`);
  return now - GUEST_RETENTION_MS;
}

/** Whether a guest last seen at `lastSeen` (ms) is due for deletion at `now`; exactly 90 days is not yet. */
export function isGuestExpired(lastSeen: number, now: number): boolean {
  return lastSeen < guestCleanupCutoff(now);
}
