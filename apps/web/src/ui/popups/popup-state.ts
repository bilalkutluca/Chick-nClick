// Which popup is open on the game screen (PBI-41).
import type { OfflineSummary } from '@chicken-farm/shared';

export type Popup =
  | { kind: 'prestige' }
  | { kind: 'offline'; summary: OfflineSummary }
  | { kind: 'device' }
  | { kind: 'flag' }
  // "Save your account" (PBI-34): opened from the guest strip, and by ?popup=account for testing
  | { kind: 'account' }
  // "Delete account" (PBI-33): until the menu of PBI-43 opens it, ?popup=delete does
  | { kind: 'delete' }
  // The leaderboard (PBI-31): until the menu of PBI-43 opens it, ?popup=leaderboard does
  | { kind: 'leaderboard' }
  // The friends (PBI-32): until the menu of PBI-43 opens it, ?popup=friends does
  | { kind: 'friends' }
  // Achievements (PBI-42): until the menu of PBI-43 opens it, ?popup=achievements does
  | { kind: 'achievements' }
  // "Log in" (PBI-43): until the menu of PBI-43 opens it, ?popup=login does
  | { kind: 'login' }
  // The menu of the top bar and the screens it opens (PBI-43)
  | { kind: 'menu' }
  | { kind: 'settings' }
  | { kind: 'account-screen' };

/** The return summary ?popup=offline shows: 4 hours of 25 Level 1 auto-clickers (TC-29-04) */
export const SAMPLE_OFFLINE: OfflineSummary = { seconds: 14_400, eggs: 40_392, goldenEggs: 30 };

/**
 * ?popup=offline|device|flag|account|delete|leaderboard|friends|achievements|login opens a popup that normally comes from
 * the server (POST /api/session gives `offline` and `flagged`, a 409 SESSION_REPLACED the other device), or from the
 * menu of PBI-43. Since PBI-34 (#94) the game shows the real ones; this stays as
 * a test hook because they are hard to cause on purpose (4 hours away, a second device, an unusual save). Opening one
 * this way changes nothing in the save, and "Continue here" only closes it.
 */
export function popupFromSearch(search: string): Popup | null {
  switch (new URLSearchParams(search).get('popup')) {
    case 'offline':
      return { kind: 'offline', summary: SAMPLE_OFFLINE };
    case 'device':
      return { kind: 'device' };
    case 'flag':
      return { kind: 'flag' };
    case 'account':
      return { kind: 'account' };
    case 'delete':
      return { kind: 'delete' };
    case 'leaderboard':
      return { kind: 'leaderboard' };
    case 'friends':
      return { kind: 'friends' };
    case 'achievements':
      return { kind: 'achievements' };
    case 'login':
      return { kind: 'login' };
    default:
      return null;
  }
}
