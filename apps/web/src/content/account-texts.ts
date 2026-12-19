// In-game words about accounts (GDD §6.1). The number of days comes from packages/shared.
import { GUEST_RETENTION_DAYS, PASSWORD_RULES, type ApiErrorCode } from '@chicken-farm/shared';

/** Shown to a guest at a good moment, the first prestige (§6.1-4) */
export const GUEST_REMINDER = `You are playing as a guest. Guest accounts that are not opened for ${GUEST_RETENTION_DAYS} days are deleted. Save your account to keep your progress.`;

// ---- "Save your account" (PBI-34, ADR 0003, §6.1-2, §6.1-3) ----

export const ACCOUNT_TITLE = 'Save your account';
export const ACCOUNT_INTRO =
  'Add an email and a password to keep your game safe. Your game stays exactly as it is.';

/** Said under the field that is wrong, before anything is sent */
export const ACCOUNT_FIELD_ERRORS = {
  email: 'Enter a valid email address.',
  username: 'Use 3 to 16 English letters, digits or underscores.',
  usernameNotAllowed: 'Choose another username.',
  password: `Use at least ${PASSWORD_RULES.minLength} characters and at most ${PASSWORD_RULES.maxBytes} bytes.`,
} as const;

/** What the server answered, by its error code */
export const ACCOUNT_SERVER_ERRORS: Partial<Record<ApiErrorCode, string>> = {
  USERNAME_TAKEN: 'That username is taken. Choose another one.',
  EMAIL_TAKEN:
    'That email belongs to an account that cannot be joined this way. Use another email.',
  INVALID_CREDENTIALS:
    'That email already has an account, and this is not its password. Use that account’s password, or another email.',
  RATE_LIMITED: 'Too many tries. Wait a while and try again.',
  UNAUTHENTICATED: 'This device is not signed in any more. Reload the game and try again.',
};
export const ACCOUNT_UNREACHABLE = 'The farm server cannot be reached. Try again in a moment.';
export const ACCOUNT_OTHER_ERROR = 'The account could not be saved. Try again.';

export const accountSaved = (username: string) => `Saved. Your game now belongs to ${username}.`;

/** The account being saved already has a game (LINK_CONFLICT): the player chooses which one lives */
export const linkConflictText = (email: string) =>
  `The account ${email} already has a game. Choose the game you want to keep.`;
export const keepThisGame = (level: number) => `Keep this game (Level ${level})`;
export const keepThisGameNote = 'The game of that account is deleted.';
export const keepOtherGame = (level: number) => `Use that game (Level ${level})`;
export const keepOtherGameNote = 'The game on this device is deleted.';

// ---- "Delete account" (PBI-33, §6.5) ----

export const DELETE_TITLE = 'Delete account';
export const DELETE_INTRO = 'This deletes your account and your game at once. It cannot be undone.';
export const DELETE_ITEMS = [
  'Your account and your game',
  'Your device keys: every device you are signed in on is signed out',
  'Your place on the leaderboard, and your friendships if you have any',
] as const;
export const DELETE_FLAG_NOTE =
  'Notes about unusual saves, if there are any, stay without anything that points to you.';
export const DELETE_CONFIRM = 'Delete my account';
export const DELETE_DONE_TITLE = 'Account deleted';
export const DELETE_DONE =
  'Your account and your game were deleted. Nothing about you is stored on the farm server any more.';
export const DELETE_RESTART = 'Start a new game';
export const DELETE_UNREACHABLE =
  'The farm server cannot be reached, so nothing was deleted. Try again in a moment.';
export const DELETE_OTHER_ERROR = 'The account could not be deleted. Try again.';

// ---- "Log in", "Forgot?" and "Log out" (PBI-43, §1) ----

export const LOGIN_TITLE = 'Log in';
export const LOGIN_NAME_LABEL = 'Username or e-mail';
export const LOGIN_PASSWORD_LABEL = 'Password';
export const LOGIN_BUTTON = 'Log in';
export const LOGIN_FORGOT = 'Forgot?';
export const LOGIN_CREATE = 'Create account';
/** A guest's game on this device is not carried over to the account it logs in to (ADR 0003) */
export const LOGIN_GUEST_NOTE =
  'Logging in plays that account’s game here. To keep this guest game, save it as an account first.';
export const LOGIN_EMPTY = 'Enter your username or e-mail and your password.';
export const LOGIN_SERVER_ERRORS: Partial<Record<ApiErrorCode, string>> = {
  INVALID_CREDENTIALS: 'Wrong username, e-mail or password.',
  INVALID_REQUEST: 'Enter your username or e-mail and your password.',
  RATE_LIMITED: 'Too many tries. Wait a while and try again.',
};
export const LOGIN_OTHER_ERROR = 'You could not be logged in. Try again.';
export const loggedIn = 'You are logged in.';

export const RESET_TITLE = 'Forgot your password?';
export const RESET_INTRO =
  'Enter the e-mail of your account. We send you a link to set a new password.';
export const RESET_EMAIL_LABEL = 'E-mail';
export const RESET_BUTTON = 'Send link';
export const RESET_BACK = 'Back to log in';
export const RESET_INVALID = 'Enter a valid email address.';
/** The same words whether an account has the email or not, as the server answers (PBI-27) */
export const RESET_SENT = 'If an account has this e-mail, a link is on its way. Check your inbox.';
export const RESET_OTHER_ERROR = 'The link could not be sent. Try again later.';

export const LOGOUT_BUTTON = 'Log out';
export const LOGOUT_FAILED = 'You could not be logged out. Try again.';
/** Logging out waits until the account has its latest game; without the server it cannot */
export const LOGOUT_UNREACHABLE =
  'The farm server cannot be reached, so you are still logged in and your game is kept. Try again in a moment.';
export const LOGGED_OUT = 'You are logged out. This device now plays a new guest game.';
