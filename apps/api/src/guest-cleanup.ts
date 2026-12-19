// Guest accounts that are not opened for 90 days are deleted (GDD §6.1-6). Render's free plan has no cron jobs, so the
// API runs the cleanup itself: once at start and then every few hours. Deleting the same guests twice is harmless.
import { guestCleanupCutoff } from '@chicken-farm/shared';
import type { AccountStore } from './accounts.js';

/** How often the cleanup runs while the API is up */
export const GUEST_CLEANUP_INTERVAL_MS = 6 * 60 * 60 * 1000;

/** Deletes the guests unseen for 90 days at `now`; returns how many. */
export async function runGuestCleanup(store: AccountStore, now: Date): Promise<number> {
  const deleted = await store.deleteStaleGuests(new Date(guestCleanupCutoff(now.getTime())));
  if (deleted > 0)
    console.log(`Guest cleanup: deleted ${deleted} guest account(s) unseen for 90 days.`);
  return deleted;
}

/** Runs the cleanup now and every `intervalMs`; a failed run is logged and retried at the next one. Returns stop. */
export function startGuestCleanup(
  store: AccountStore,
  now: () => Date = () => new Date(),
  intervalMs: number = GUEST_CLEANUP_INTERVAL_MS,
): () => void {
  const run = () => {
    runGuestCleanup(store, now()).catch((error: unknown) => {
      console.error('Guest cleanup failed:', error);
    });
  };
  run();
  const timer = setInterval(run, intervalMs);
  // The timer must not keep the process alive on shutdown
  timer.unref();
  return () => clearInterval(timer);
}
