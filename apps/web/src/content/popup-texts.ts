// In-game words of the popups (GDD §1 "Açılır pencereler", §4.2, §4.3, §6.2). Numbers come from the engine.

/** What prestige is, said in its confirmation (§1, hint 6) */
export const PRESTIGE_EXPLAINED =
  'Start a new round with a permanent bonus: it multiplies what every tap and every auto-click earns, in every round after this one.';

/** What a prestige resets and what it keeps (§4.3) */
export const PRESTIGE_LOSES = [
  'Eggs',
  'Chickens (you start again with one Level 1 chicken)',
  'Auto-clickers',
  'The purchase counters of this round (prices start again)',
  'The active feed',
] as const;
export const PRESTIGE_KEEPS = [
  'Golden eggs and upgrades',
  'Player level and XP',
  'Prestige points',
  'Achievements',
] as const;

/** The flag notice, in words that blame nobody (§6.2) */
export const FLAG_NOTICE =
  'We noticed unusual progress on your account, so it is not shown on the leaderboards for now. If you think this is a mistake, write to us and we will look at it.';
/** Where to write: the project's public issue tracker */
export const CONTACT_URL = 'https://github.com/bedirhan20/chicken-farm/issues';

/** The server cannot be reached (UC-1, ADR 0002): the game goes on and says so */
export const SERVER_OFFLINE = 'Farm server offline';
export const SERVER_OFFLINE_HINT =
  'You can keep playing. Your game is kept on this device and sent when the server is back.';

export const ANOTHER_DEVICE =
  'Your game was opened on another device. Continue here to play on this one; the other device stops saving.';
