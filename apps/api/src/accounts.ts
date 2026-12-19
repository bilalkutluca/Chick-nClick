// Guest accounts, the device key and the single active session (GDD §6.1-1, §6.1-5, §6.2-1; docs/api.md). The routes
// talk to an AccountStore, so they are tested against memory and run against PostgreSQL (prisma-store.ts).
import { createHash, randomBytes } from 'node:crypto';
import type { Finding, SaveGame } from '@chicken-farm/shared';

export interface Account {
  id: string;
  guest: boolean;
  /** null for a guest */
  username: string | null;
  activeSessionId: string | null;
  /** When a save of this account first broke the plausibility rules (§6.2); null while it never did */
  flaggedAt: Date | null;
}

/** What a password account is created with (PBI-25); email and usernameKey are already normalized */
export interface PasswordAccount {
  email: string;
  username: string;
  usernameKey: string;
  passwordHash: string;
}

/** What a Google account is created with (PBI-26): only the Google account ID, nothing else of Google (§6.5) */
export interface GoogleAccount {
  googleId: string;
  username: string;
  usernameKey: string;
}

/** Why a Google account could not be created: the name is taken, or the same Google account was just created */
export type GoogleSignUpRejection = 'USERNAME_TAKEN' | 'GOOGLE_TAKEN';

/** Why a password account could not be created; checked in this order */
export type SignUpRejection = 'EMAIL_TAKEN' | 'USERNAME_TAKEN';

/** How a login names the account: by its email or by its username (§6.1) */
export type LoginName = { email: string } | { usernameKey: string };

export interface StoredSave {
  version: number;
  /** Server time of the last write: offline time is measured from it (§5.2) */
  savedAt: Date;
  save: SaveGame;
}

/** What the plausibility check found in a save, and the seconds it was judged over (for the flag log) */
export interface SaveVerdict {
  findings: readonly Finding[];
  elapsedSeconds: number;
}

/**
 * Judges a save while the store holds the account's lock: it gets the stored save the new one follows and returns
 * what is wrong with the new one (PBI-30, §6.2-3). A save with findings is still written; the account is flagged.
 */
export type SaveCheck = (previous: StoredSave) => SaveVerdict;

/** A written save, and whether its account is flagged now (this save flagged it, or an earlier one did) */
export interface WrittenSave extends StoredSave {
  flagged: boolean;
}

/**
 * One player of the leaderboard query (§6.3). `rank` is shared by equal XP; `position` is the unique place in the list
 * (XP, then username), which cuts the top of the list without a tie running over the edge.
 */
export interface LeaderboardRow {
  id: string;
  username: string;
  xp: number;
  rank: number;
  position: number;
}

/** What a friend's profile and the friends list show of a player (§6.4); the level is worked out from `xp` */
export interface PlayerRow {
  id: string;
  username: string;
  xp: number;
  prestigeCount: number;
  maxChickenLevel: number;
  /** How many achievements, not which */
  achievements: number;
}

/** An open friend request, with the username of the other player (§6.4) */
export interface FriendRequestRow {
  id: string;
  username: string;
}

/**
 * Why a friend request was not made, checked in this order. `THEY_ASKED`: the other player has asked you already, so
 * there is a request to accept. `FRIEND_LIMIT`: you or they have 100 friends, or you have 100 open requests.
 */
export type FriendRequestRejection =
  'NOT_FOUND' | 'SELF' | 'ALREADY_FRIENDS' | 'ALREADY_ASKED' | 'THEY_ASKED' | 'FRIEND_LIMIT';

/** One row of the flag log (§6.2): a rule a flagged save broke. `userId` is null once the account was deleted. */
export interface FlagLogEntry {
  userId: string | null;
  saveVersion: number;
  reason: Finding['kind'];
  details: { claimed: number; allowed: number; elapsedSeconds: number };
  createdAt: Date;
}

/** Why PUT /api/save did not write (docs/api.md, "PUT /api/save runs its checks in this order") */
export type SaveRejection = 'SESSION_REPLACED' | 'STALE_VERSION';

/** What "Save account" turns a guest into (PBI-28, §6.1-2): password or Google, and a username; same user ID */
export type LinkCredentials =
  | { kind: 'password'; email: string; passwordHash: string; username: string; usernameKey: string }
  | { kind: 'google'; googleId: string; username: string; usernameKey: string };

/**
 * Why a guest could not be linked. CREDENTIALS_CHANGED: the password of the other account changed (a reset) between
 * the check and the write, so its proof no longer holds.
 */
export type LinkRejection = 'USERNAME_TAKEN' | 'EMAIL_TAKEN' | 'NOT_GUEST' | 'CREDENTIALS_CHANGED';

/** The account a "keep the guest's game" link deletes, and the password hash its owner proved (null for Google) */
export interface ReplacedAccount {
  userId: string;
  passwordHash: string | null;
}

/** PostgreSQL saves.version is a signed 32-bit integer (ADR 0001). */
export const MAX_SAVE_VERSION = 2_147_483_647;

export interface AccountStore {
  issuePasswordReset(email: string, tokenHash: string, expiresAt: Date): Promise<boolean>;
  consumePasswordReset(tokenHash: string, passwordHash: string, now: Date): Promise<boolean>;
  /** A new guest with its save at version 0 (#145) and the hash of its device key */
  createGuest(deviceKeyHash: string, save: SaveGame, now: Date): Promise<Account>;
  /** A new password account with its save at version 0 and the key of the device it signed up on */
  createPasswordAccount(
    deviceKeyHash: string,
    account: PasswordAccount,
    save: SaveGame,
    now: Date,
  ): Promise<Account | SignUpRejection>;
  /** The account a login names and its password hash; null when there is none or it has no password */
  findForLogin(name: LoginName): Promise<{ account: Account; passwordHash: string } | null>;
  findByGoogleId(googleId: string): Promise<Account | null>;
  /** A new Google account with its save at version 0 and the key of the device it signed in on */
  createGoogleAccount(
    deviceKeyHash: string,
    account: GoogleAccount,
    save: SaveGame,
    now: Date,
  ): Promise<Account | GoogleSignUpRejection>;
  /** Lets one more device use the account (a login); the account's other devices stay logged in */
  addDeviceKey(userId: string, deviceKeyHash: string): Promise<void>;
  /** Atomically rejects a password login if recovery changed the hash since verification. */
  addPasswordDeviceKey(
    userId: string,
    deviceKeyHash: string,
    expectedHash: string,
  ): Promise<boolean>;
  findByDeviceKey(deviceKeyHash: string): Promise<Account | null>;
  /** Log out (PBI-43): this device key no longer opens its account; the account's other devices stay logged in */
  removeDeviceKey(deviceKeyHash: string): Promise<void>;
  /**
   * Turns the guest `userId` into a permanent account with these credentials; no data is copied (§6.1-2). With
   * `replaceUserId` (the player chose to keep the guest's game) that account is deleted first, in one transaction.
   */
  linkGuest(
    userId: string,
    link: LinkCredentials,
    replace: ReplacedAccount | null,
    now: Date,
  ): Promise<Account | LinkRejection>;
  /**
   * "Keep the existing game" (§6.1-3) in one transaction: checks the proved password hash is still current (null for
   * Google), gives this device a key of the existing account and deletes the guest, only while it is still a guest.
   */
  joinExisting(
    guestId: string,
    existing: ReplacedAccount,
    deviceKeyHash: string,
  ): Promise<'JOINED' | 'CREDENTIALS_CHANGED' | 'NOT_GUEST'>;
  /**
   * The leaderboard in one query (§6.3, PBI-31): the `size` players with the most XP, and the caller's own row when it
   * is further down. Guests and flagged accounts are left out. The level is not here: it is worked out from the XP.
   */
  leaderboard(userId: string, size: number): Promise<LeaderboardRow[]>;
  /** A permanent player by username key, with what a profile shows; null for an unknown name and for a guest (§6.4) */
  findPlayer(usernameKey: string): Promise<PlayerRow | null>;
  /** The friends (by username), and the open requests to and from the player (§6.4) */
  listFriends(userId: string): Promise<{
    friends: PlayerRow[];
    incoming: FriendRequestRow[];
    outgoing: FriendRequestRow[];
  }>;
  /** Asks the player with this username key to be a friend; the row is the new request with the name asked */
  sendFriendRequest(
    fromUserId: string,
    toUsernameKey: string,
  ): Promise<FriendRequestRow | FriendRequestRejection>;
  /** The addressee accepts: both become friends and the request is gone. The row is the new friend (the asker) */
  acceptFriendRequest(
    userId: string,
    requestId: string,
  ): Promise<PlayerRow | 'NOT_FOUND' | 'FRIEND_LIMIT'>;
  /** The addressee declines: the request is gone. False when it is not theirs or not there */
  declineFriendRequest(userId: string, requestId: string): Promise<boolean>;
  /** Ends a friendship on both sides. False when they are not friends */
  removeFriend(userId: string, friendId: string): Promise<boolean>;
  /**
   * The player and the friends, ranked by XP among themselves like the global list (§6.4); the flagged and the
   * guests are left out. Every row is returned (at most 101), `size` is not needed.
   */
  friendsLeaderboard(userId: string): Promise<LeaderboardRow[]>;
  /** The XP of an account's save, for the levels shown in a link conflict (§6.1-3) */
  saveXp(userId: string): Promise<number>;
  /** The flag log rows of one account (null: the rows of deleted accounts), newest first */
  listFlagLogs(userId: string | null): Promise<FlagLogEntry[]>;
  /** Deletes an account with its save and device keys; its flag log rows stay, without the account (§6.5) */
  deleteAccount(userId: string): Promise<void>;
  /** Deletes the guests last seen before `seenBefore` (§6.1-6); returns how many */
  deleteStaleGuests(seenBefore: Date): Promise<number>;
  /**
   * Makes `sessionId` the only active session and stores the save again with version + 1 and saved_at = now, so
   * an answer that got lost before this point is stale (docs/api.md, POST /api/session). `settle` gets the stored
   * save under the lock and returns the save to store, e.g. with the offline earnings added (PBI-29, §5.2); it
   * runs exactly once per call. Without it the save is stored as it was.
   */
  startSession(
    userId: string,
    sessionId: string,
    now: Date,
    settle?: (previous: StoredSave) => SaveGame,
  ): Promise<StoredSave>;
  /**
   * Writes when `sessionId` is the active session and `baseVersion` the stored version, checked in that order. Then
   * `check` judges the save: findings flag the account (first time: `flaggedAt` = now) and are written to the flag
   * log, in the same transaction, and the save is written all the same (§6.2).
   */
  writeSave(
    userId: string,
    sessionId: string,
    baseVersion: number,
    save: SaveGame,
    now: Date,
    check?: SaveCheck,
  ): Promise<WrittenSave | SaveRejection>;
}

/** The cookie that holds the device key: the login of every account, guest included (docs/api.md) */
export const DEVICE_COOKIE = 'device_key';
/** 400 days, the most Chrome allows; every POST /api/session sets it again */
export const DEVICE_COOKIE_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;

/** 256 random bits, safe in a cookie */
export function newDeviceKey(): string {
  return randomBytes(32).toString('base64url');
}

/** The key has 256 random bits, so a plain SHA-256 is enough: there is nothing to guess (unlike a password) */
export function hashDeviceKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

/** The value of one cookie from a Cookie header, or null. */
export function readCookie(header: string | undefined, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === name) {
      const value = part.slice(eq + 1).trim();
      return value === '' ? null : value;
    }
  }
  return null;
}
