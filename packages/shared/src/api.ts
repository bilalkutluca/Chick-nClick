import { PASSWORD_RULES, passwordByteLength } from './password-reset.js';
// Request and response bodies of the API (GDD §6, §7.3; agreed in #145, endpoints listed in docs/api.md).
// Request bodies are zod schemas because the server must validate them; responses are types the server fills in.

import { z } from 'zod';
import { saveGameSchema, type SaveGame } from './save.js';

export const API_ERROR_CODES = [
  'INVALID_REQUEST',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'GUEST_NOT_ALLOWED',
  'NOT_FOUND',
  'STALE_VERSION',
  'SESSION_REPLACED',
  'USERNAME_TAKEN',
  'EMAIL_TAKEN',
  'LINK_CONFLICT',
  'FRIEND_LIMIT',
  'RATE_LIMITED',
  'USERNAME_REQUIRED',
  'GOOGLE_UNAVAILABLE',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export interface ApiError {
  error: { code: ApiErrorCode; message: string };
}

/** The account being linked already has a game; the client shows both levels and asks which to keep (§6.1) */
export interface LinkConflictError {
  error: { code: 'LINK_CONFLICT'; message: string; guestLevel: number; existingLevel: number };
}

// ---- Accounts (§6.1) ----

/** 3–16 English letters, digits or underscores; uniqueness ignores case */
export const usernameSchema = z.string().regex(/^[A-Za-z0-9_]{3,16}$/);
const email = z.email();
/** bcrypt only reads the first 72 bytes */
const password = z
  .string()
  .min(PASSWORD_RULES.minLength)
  .max(PASSWORD_RULES.maxBytes)
  .refine((value) => passwordByteLength(value) <= PASSWORD_RULES.maxBytes);
const keep = z.enum(['guest', 'existing']).optional();

export const registerRequestSchema = z.object({ email, username: usernameSchema, password });
/** `login` is an email or a username */
export const loginRequestSchema = z.object({
  login: z.string().min(1),
  password: z.string().min(1),
});
/**
 * `username` is only needed for the first sign-in of a Google account, which creates the account (§6.1). It is checked
 * against the username rules only then, so a returning player with an old or empty field still logs in.
 */
export const googleLoginRequestSchema = z.object({
  idToken: z.string().min(1),
  username: z.string().optional(),
});
/** Turns the guest into a permanent account; `keep` is sent again after a LINK_CONFLICT */
export const linkRequestSchema = z.discriminatedUnion('method', [
  z.object({ method: z.literal('password'), email, username: usernameSchema, password, keep }),
  z.object({
    method: z.literal('google'),
    idToken: z.string().min(1),
    username: usernameSchema,
    keep,
  }),
]);
export const passwordResetRequestSchema = z.object({ email });
export const passwordResetConfirmSchema = z.object({ token: z.string().min(1), password });

export type RegisterRequest = z.infer<typeof registerRequestSchema>;
export type LoginRequest = z.infer<typeof loginRequestSchema>;
export type GoogleLoginRequest = z.infer<typeof googleLoginRequestSchema>;
export type LinkRequest = z.infer<typeof linkRequestSchema>;
export type PasswordResetRequest = z.infer<typeof passwordResetRequestSchema>;
export type PasswordResetConfirm = z.infer<typeof passwordResetConfirmSchema>;

/** The device key is set as an httpOnly cookie, never in the body */
export interface AccountResponse {
  user: { id: string; username: string | null; guest: boolean };
}

// ---- Session and save (§5.2, §6.2) ----

/** What the return screen shows: "While you were away you earned X eggs" (§5.2) */
export interface OfflineSummary {
  seconds: number;
  eggs: number;
  goldenEggs: number;
}

/** POST /session: starts the only active session and returns the latest save with offline earnings applied */
export interface SessionResponse {
  /** Who the device key belongs to, so a device that only opens the game knows whether to offer "Save your account" */
  user: AccountResponse['user'];
  sessionId: string;
  version: number;
  savedAt: number;
  save: SaveGame;
  /** null when the player was away too briefly to earn anything */
  offline: OfflineSummary | null;
  flagged: boolean;
}

/** A prestige is sent as a save too (§7.3) */
export const putSaveRequestSchema = z.object({
  sessionId: z.string().min(1),
  /** The version of the last save the client received; the next request uses the returned `version` */
  baseVersion: z.int().nonnegative(),
  save: saveGameSchema,
});

export type PutSaveRequest = z.infer<typeof putSaveRequestSchema>;

/** A save that breaks the rules is still accepted; `flagged` tells the client to show the notice (§6.2) */
export interface PutSaveResponse {
  version: number;
  savedAt: number;
  flagged: boolean;
}

// ---- Leaderboard and friends (§6.3, §6.4) ----

/** How many players the global leaderboard lists (§6.3); the caller's own entry comes in addition when it is further down */
export const LEADERBOARD_SIZE = 100;

export interface LeaderboardEntry {
  /** 1 for the most XP; players with the same XP share a rank */
  rank: number;
  username: string;
  level: number;
  xp: number;
}

/** Sorted by XP. Guests and flagged accounts are not listed, so their `me` is null */
export interface LeaderboardResponse {
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

/** A player has at most this many friends, and at most this many open friend requests of their own (§6.4) */
export const MAX_FRIENDS = 100;

export interface PlayerProfile {
  id: string;
  username: string;
  level: number;
  prestigeCount: number;
  maxChickenLevel: number;
  achievements: number;
}

export interface FriendRequest {
  id: string;
  username: string;
}

export interface FriendsResponse {
  friends: PlayerProfile[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
}

export const friendRequestSchema = z.object({ username: usernameSchema });

export type FriendRequestBody = z.infer<typeof friendRequestSchema>;
