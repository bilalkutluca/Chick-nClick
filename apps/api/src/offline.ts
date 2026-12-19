// Offline earnings when the game is opened (GDD §5.2, PBI-29): the time between the server timestamp of the last
// save and the server clock, so changing the device clock has no effect. The rule itself is in packages/shared.
import { applyOfflineEarnings, saveGameSchema, type OfflineResult } from '@chicken-farm/shared';
import type { StoredSave } from './accounts.js';

/**
 * The save to store at the start of a session and the return screen summary. Never throws: a save that cannot be
 * paid earns nothing, so it can never stop the player from opening the game.
 */
export function settleOffline(previous: StoredSave, now: Date): OfflineResult {
  const nothing = { save: previous.save, summary: null };
  // A stored save of an older format earns nothing until it is migrated; the store has logged it already
  const parsed = saveGameSchema.safeParse(previous.save);
  if (!parsed.success) return nothing;
  try {
    return applyOfflineEarnings(parsed.data, now.getTime() - previous.savedAt.getTime());
  } catch (error) {
    console.error('Offline earnings skipped for a save the rules reject:', error);
    return nothing;
  }
}
