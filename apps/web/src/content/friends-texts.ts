// In-game words of the friends (GDD §6.4, PBI-32). The numbers come from the server.

export const FRIENDS_TITLE = 'Friends';
export const FRIENDS_LOADING = 'Loading…';
export const FRIENDS_UNREACHABLE = 'The farm server cannot be reached. Try again in a moment.';
export const FRIENDS_OTHER_ERROR = 'That did not work. Try again.';

export const FRIENDS_ADD_TITLE = 'Add a friend';
export const FRIENDS_ADD_HELP = 'Ask a player by username.';

/** The text of each refusal of "send a request", by what the server said (the code is all it says, §docs/api.md) */
export const FRIENDS_ASK_ERRORS = {
  NOT_FOUND: 'No player has that username. Guests have none.',
  INVALID_REQUEST:
    'You cannot ask this player: it may be you, a friend, someone you asked, or someone who asked you (accept their request).',
  FRIEND_LIMIT: 'You or that player have 100 friends, or you have 100 requests waiting.',
  RATE_LIMITED: 'Too many tries. Wait a while and try again.',
  GUEST_NOT_ALLOWED: 'Save your account to add friends.',
} as const;
export const FRIENDS_USERNAME_RULE = 'Use 3 to 16 English letters, digits or underscores.';
export const friendsAsked = (username: string) => `Asked ${username}. They can accept now.`;

export const FRIENDS_INCOMING_TITLE = 'Asked you';
export const FRIENDS_OUTGOING_TITLE = 'You asked';
export const FRIENDS_LIST_TITLE = 'Your friends';
export const FRIENDS_NO_FRIENDS = 'No friends yet. Ask a player by their username.';
export const FRIENDS_WAITING = 'Waiting for an answer';
export const FRIENDS_ACCEPT_LIMIT =
  'You or that player have 100 friends, so this cannot be accepted.';
export const friendsAccepted = (username: string) => `You and ${username} are friends now.`;
export const friendsRemoved = (username: string) => `${username} is not your friend any more.`;

/** What a friend sees of a player (§6.4): nothing else is shown */
export const profileLine = (p: {
  level: number;
  prestigeCount: number;
  maxChickenLevel: number;
  achievements: number;
}) =>
  `Level ${p.level} · ${p.prestigeCount} prestige${p.prestigeCount === 1 ? '' : 's'} · best chicken Level ${p.maxChickenLevel} · ${p.achievements} achievement${p.achievements === 1 ? '' : 's'}`;

export const FRIENDS_GUEST = 'Guests have no friends. Save your account to add some.';
