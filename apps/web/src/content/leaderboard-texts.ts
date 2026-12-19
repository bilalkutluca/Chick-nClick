// In-game words of the leaderboard (GDD §6.3, PBI-31). The numbers come from the server.

export const LEADERBOARD_TITLE = 'Leaderboard';
export const LEADERBOARD_SORTED = 'Sorted by total XP.';
export const LEADERBOARD_EMPTY = 'Nobody is on the leaderboard yet.';
export const LEADERBOARD_LOADING = 'Loading…';
export const LEADERBOARD_UNREACHABLE = 'The farm server cannot be reached. Try again in a moment.';
export const LEADERBOARD_OTHER_ERROR = 'The leaderboard could not be loaded. Try again.';
/** A guest has no username, so it is not listed (§6.1-5) */
export const LEADERBOARD_GUEST =
  'Guests are not on the leaderboard. Save your account to appear on it.';
/** A flagged account is left out too (§6.2); the words blame nobody */
export const LEADERBOARD_NOT_LISTED = 'You are not shown on the leaderboard for now.';
/** The friends tab with nobody but the player on it (or nobody at all: a flagged player with no friends) (PBI-32) */
export const LEADERBOARD_NO_FRIENDS = 'Add friends to compare your progress with theirs.';
