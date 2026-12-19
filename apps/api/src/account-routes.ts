// Routes of PBI-23 (docs/api.md): POST /api/auth/guest, POST /api/session and PUT /api/save, plus the guard that
// keeps guests out of the permanent routes (§6.1-5). Plausibility checks and flags: PBI-30; offline earnings (PBI-29)
// in offline.ts.
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  PASSWORD_RULES,
  googleLoginRequestSchema,
  isUsernameAllowed,
  linkRequestSchema,
  loginRequestSchema,
  newSave,
  normalizeEmail,
  LEADERBOARD_SIZE,
  friendRequestSchema,
  checkSave,
  playerLevelFromXp,
  putSaveRequestSchema,
  registerRequestSchema,
  usernameKey,
  usernameSchema,
  type AccountResponse,
  type FriendsResponse,
  type LeaderboardEntry,
  type LeaderboardResponse,
  type PlayerProfile,
  type LinkConflictError,
  type OfflineSummary,
  type PutSaveResponse,
  type SessionResponse,
} from '@chicken-farm/shared';
import {
  DEVICE_COOKIE,
  DEVICE_COOKIE_MAX_AGE_MS,
  hashDeviceKey,
  newDeviceKey,
  readCookie,
  type Account,
  type AccountStore,
  type LinkCredentials,
  type LeaderboardRow,
  type PlayerRow,
  type LoginName,
  type SaveCheck,
} from './accounts.js';
import { sendError } from './errors.js';
import { GoogleUnavailableError, googleNotConfigured, type GoogleVerifier } from './google.js';
import { settleOffline } from './offline.js';
import { callerOf, rateLimit, windowCounter } from './rate-limit.js';

export interface AccountDeps {
  store: AccountStore;
  /** Server time; the device clock is never trusted (§5.2) */
  now?: () => Date;
  /** Checks a Google ID token (google.ts); without GOOGLE_CLIENT_ID every Google sign-in is refused */
  verifyGoogleToken?: GoogleVerifier;
  /** Per-IP limits; tests set their own */
  limits?: { guest: number; perMinute: number; login?: number };
}

/** bcrypt cost: 2^10 rounds, about 100 ms per hash on the server (§6.1: passwords only as bcrypt hashes) */
export const BCRYPT_COST = PASSWORD_RULES.bcryptCost;
/** Compared when a login names no account, so an unknown name takes as long as a wrong password */
const NO_ACCOUNT_HASH = bcrypt.hashSync('no account has this password', BCRYPT_COST);

/** bcrypt reads only the first 72 bytes; longer passwords would be cut silently, so they are refused */
const MAX_PASSWORD_BYTES = PASSWORD_RULES.maxBytes;
/** The longest email address (RFC 5321) */
const MAX_EMAIL_LENGTH = 254;
const bytes = (text: string) => new TextEncoder().encode(text).length;

/** Failed logins per account before it waits (on top of the per-IP limit), and how long it waits */
const ACCOUNT_FAILURES = 10;
const ACCOUNT_FAILURE_WINDOW_MS = 15 * 60 * 1000;

const accountBody = (account: Account): AccountResponse => ({
  user: { id: account.id, username: account.username, guest: account.guest },
});

/** Routes that need a permanent account; guests get 403 GUEST_NOT_ALLOWED (docs/api.md, Auth "permanent") */
export const PERMANENT_ROUTES = ['/leaderboard/friends', '/friends', '/players'];

export function accountRouter({
  store,
  now = () => new Date(),
  limits = { guest: 10, perMinute: 120 },
  verifyGoogleToken = googleNotConfigured,
}: AccountDeps) {
  const router = express.Router();
  // A new account (guest or password) writes rows and needs no account, so it has the tightest limit: 10 an hour per IP
  const guestLimit = rateLimit({ max: limits.guest, windowMs: 60 * 60 * 1000 });
  // Its own count, so sign-ups and guests behind one network (a school) do not use up each other's limit
  // New password and Google accounts share it: 10 an hour per IP, counting only the accounts that were created
  const creations = windowCounter({ max: limits.guest, windowMs: 60 * 60 * 1000 });
  const registerLimit = rateLimit({
    max: limits.guest,
    windowMs: 60 * 60 * 1000,
    counts: (res) => res.statusCode === 201,
    counter: creations,
  });
  // Guessing passwords: 20 logins per 15 minutes per IP, and 10 failures per account (below)
  const loginLimit = rateLimit({ max: limits.login ?? 20, windowMs: 15 * 60 * 1000 });
  /** login name → failed logins in the current window; one guesser spread over many IPs still meets it */
  const failures = new Map<string, { start: number; count: number }>();
  const failuresOf = (name: string, time: number) => {
    const window = failures.get(name);
    return window && time - window.start < ACCOUNT_FAILURE_WINDOW_MS ? window : null;
  };
  // A save every 15 s is 4 a minute; 120 leaves room for many tabs behind one IP (a school network)
  const requestLimit = rateLimit({ max: limits.perMinute, windowMs: 60 * 1000 });

  const setDeviceCookie = (res: Response, key: string) => {
    res.cookie(DEVICE_COOKIE, key, {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: DEVICE_COOKIE_MAX_AGE_MS,
      path: '/api',
    });
  };

  /** Finds the account of the device key cookie; 401 UNAUTHENTICATED without one or for an unknown key */
  const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    const key = readCookie(req.headers.cookie, DEVICE_COOKIE);
    const account = key ? await store.findByDeviceKey(hashDeviceKey(key)) : null;
    if (!account) {
      sendError(res, 401, 'UNAUTHENTICATED', 'No valid device key.');
      return;
    }
    res.locals.account = account;
    res.locals.deviceKey = key;
    next();
  };
  const accountOf = (res: Response) => res.locals.account as Account;
  /** With the attributes it was set with, or the browser keeps it */
  const clearDeviceCookie = (res: Response) =>
    res.clearCookie(DEVICE_COOKIE, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api' });

  // The first visit: a real account on the server and its key on the device, no login screen (§6.1-1)
  router.post('/auth/guest', guestLimit, async (_req, res) => {
    const key = newDeviceKey();
    const account = await store.createGuest(hashDeviceKey(key), newSave(), now());
    setDeviceCookie(res, key);
    res.status(201).json(accountBody(account));
  });

  // A password account: email required, username by the rules of §6.1, password stored only as a bcrypt hash
  router.post('/auth/register', registerLimit, async (req, res) => {
    const parsed = registerRequestSchema.safeParse(req.body);
    if (
      !parsed.success ||
      !isUsernameAllowed(parsed.data.username) ||
      bytes(parsed.data.password) > MAX_PASSWORD_BYTES ||
      parsed.data.email.length > MAX_EMAIL_LENGTH
    ) {
      sendError(
        res,
        400,
        'INVALID_REQUEST',
        'Email, username or password does not follow the rules.',
      );
      return;
    }
    const { email, username, password } = parsed.data;
    const key = newDeviceKey();
    const result = await store.createPasswordAccount(
      hashDeviceKey(key),
      {
        email: normalizeEmail(email),
        username,
        usernameKey: usernameKey(username),
        passwordHash: await bcrypt.hash(password, BCRYPT_COST),
      },
      newSave(),
      now(),
    );
    if (result === 'EMAIL_TAKEN' || result === 'USERNAME_TAKEN') {
      const what = result === 'EMAIL_TAKEN' ? 'email' : 'username';
      sendError(res, 409, result, `This ${what} already has an account.`);
      return;
    }
    setDeviceCookie(res, key);
    res.status(201).json(accountBody(result));
  });

  // Login with the email or the username; this device gets its own key, the account's other devices stay logged in
  router.post('/auth/login', loginLimit, async (req, res) => {
    const parsed = loginRequestSchema.safeParse(req.body);
    if (
      !parsed.success ||
      parsed.data.login.length > MAX_EMAIL_LENGTH ||
      bytes(parsed.data.password) > MAX_PASSWORD_BYTES
    ) {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not a valid LoginRequest.');
      return;
    }
    const { login, password } = parsed.data;
    const name: LoginName = login.includes('@')
      ? { email: normalizeEmail(login) }
      : { usernameKey: usernameKey(login) };
    const nameKey = 'email' in name ? name.email : name.usernameKey;
    const time = now().getTime();
    const failed = failuresOf(nameKey, time);
    if (failed && failed.count >= ACCOUNT_FAILURES) {
      sendError(
        res,
        429,
        'RATE_LIMITED',
        'Too many failed logins for this account; try again later.',
      );
      return;
    }
    const found = await store.findForLogin(name);
    // Always one bcrypt comparison, so the time does not tell whether the name exists
    const matches = await bcrypt.compare(password, found?.passwordHash ?? NO_ACCOUNT_HASH);
    if (!found || !matches) {
      if (failed) failed.count += 1;
      else failures.set(nameKey, { start: time, count: 1 });
      sendError(res, 401, 'INVALID_CREDENTIALS', 'Wrong login or password.');
      return;
    }
    failures.delete(nameKey);
    const key = newDeviceKey();
    const added = await store.addPasswordDeviceKey(
      found.account.id,
      hashDeviceKey(key),
      found.passwordHash,
    );
    if (!added) {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'Wrong login or password.');
      return;
    }
    setDeviceCookie(res, key);
    res.json(accountBody(found.account));
  });

  // Google sign-in (§6.1): the first one creates the account with a chosen username, later ones log in. Only the
  // Google account ID is stored (§6.5). Creating counts toward the sign-up limit, every call toward the login limit
  // The sign-up limit is checked only where an account would be created, so a full limit never blocks a login
  router.post('/auth/google', loginLimit, async (req, res) => {
    const parsed = googleLoginRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not a valid GoogleLoginRequest.');
      return;
    }
    const { idToken, username } = parsed.data;
    let googleId: string | null;
    try {
      googleId = await verifyGoogleToken(idToken);
    } catch (error) {
      if (!(error instanceof GoogleUnavailableError)) throw error;
      sendError(res, 503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is not available right now.');
      return;
    }
    if (!googleId) {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'The Google sign-in could not be verified.');
      return;
    }
    const logIn = async (account: Account) => {
      const key = newDeviceKey();
      await store.addDeviceKey(account.id, hashDeviceKey(key));
      setDeviceCookie(res, key);
      res.json(accountBody(account));
    };
    const existing = await store.findByGoogleId(googleId);
    if (existing) {
      await logIn(existing);
      return;
    }
    if (!username) {
      // The client then asks the player for a username and sends the same token again with it
      sendError(
        res,
        400,
        'USERNAME_REQUIRED',
        'No account for this Google account yet; choose a username.',
      );
      return;
    }
    if (!isUsernameAllowed(username)) {
      sendError(res, 400, 'INVALID_REQUEST', 'The username does not follow the rules.');
      return;
    }
    if (creations.isFull(callerOf(req))) {
      sendError(
        res,
        429,
        'RATE_LIMITED',
        'Too many new accounts from this network; try again later.',
      );
      return;
    }
    const key = newDeviceKey();
    const result = await store.createGoogleAccount(
      hashDeviceKey(key),
      { googleId, username, usernameKey: usernameKey(username) },
      newSave(),
      now(),
    );
    if (result === 'USERNAME_TAKEN') {
      sendError(res, 409, 'USERNAME_TAKEN', 'This username already has an account.');
      return;
    }
    if (result === 'GOOGLE_TAKEN') {
      // The same Google account was created a moment ago (a double tap): log in to it
      const created = await store.findByGoogleId(googleId);
      if (created) await logIn(created);
      else sendError(res, 409, 'USERNAME_TAKEN', 'This username already has an account.');
      return;
    }
    creations.add(callerOf(req));
    setDeviceCookie(res, key);
    res.status(201).json(accountBody(result));
  });

  // "Save account" (§6.1-2): the guest of this device gets a password or Google and a username, keeping its user ID;
  // no data is copied. If the email or Google account already has a game, the player first sees both levels and
  // chooses which game to keep (§6.1-3); proving that account is theirs (password or Google token) is required.
  router.post('/auth/link', loginLimit, authenticate, async (req, res) => {
    const parsed = linkRequestSchema.safeParse(req.body);
    if (
      !parsed.success ||
      !isUsernameAllowed(parsed.data.username) ||
      (parsed.data.method === 'password' &&
        (bytes(parsed.data.password) > MAX_PASSWORD_BYTES ||
          parsed.data.email.length > MAX_EMAIL_LENGTH))
    ) {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not a valid LinkRequest.');
      return;
    }
    const guest = accountOf(res);
    if (!guest.guest) {
      sendError(res, 400, 'INVALID_REQUEST', 'This account is already saved.');
      return;
    }
    const body = parsed.data;
    const name = { username: body.username, usernameKey: usernameKey(body.username) };
    const time = now().getTime();

    // The credentials, and the account that already uses them (if any), whose owner the request must prove to be
    let link: LinkCredentials;
    let existing: Account | null;
    let provedHash: string | null = null;
    if (body.method === 'password') {
      const email = normalizeEmail(body.email);
      // The same per-account lock as /auth/login: guessing a password through link is no way around it
      const failed = failuresOf(email, time);
      if (failed && failed.count >= ACCOUNT_FAILURES) {
        sendError(
          res,
          429,
          'RATE_LIMITED',
          'Too many failed tries for this account; try again later.',
        );
        return;
      }
      const found = await store.findForLogin({ email });
      // One comparison and one hash on every path, so the time does not tell whether the email has an account
      const matches = await bcrypt.compare(body.password, found?.passwordHash ?? NO_ACCOUNT_HASH);
      const freshHash = await bcrypt.hash(body.password, BCRYPT_COST);
      if (found && !matches) {
        if (failed) failed.count += 1;
        else failures.set(email, { start: time, count: 1 });
        sendError(res, 401, 'INVALID_CREDENTIALS', 'Wrong password for this email.');
        return;
      }
      failures.delete(email);
      existing = found?.account ?? null;
      provedHash = found?.passwordHash ?? null;
      link = { kind: 'password', email, passwordHash: provedHash ?? freshHash, ...name };
    } else {
      let googleId: string | null;
      try {
        googleId = await verifyGoogleToken(body.idToken);
      } catch (error) {
        if (!(error instanceof GoogleUnavailableError)) throw error;
        sendError(res, 503, 'GOOGLE_UNAVAILABLE', 'Google sign-in is not available right now.');
        return;
      }
      if (!googleId) {
        sendError(res, 401, 'INVALID_CREDENTIALS', 'The Google sign-in could not be verified.');
        return;
      }
      existing = await store.findByGoogleId(googleId);
      link = { kind: 'google', googleId, ...name };
    }

    if (existing && !body.keep) {
      const conflict: LinkConflictError = {
        error: {
          code: 'LINK_CONFLICT',
          message: 'This account already has a game; choose which game to keep.',
          guestLevel: playerLevelFromXp(await store.saveXp(guest.id)),
          existingLevel: playerLevelFromXp(await store.saveXp(existing.id)),
        },
      };
      res.status(409).json(conflict);
      return;
    }
    const proved = existing ? { userId: existing.id, passwordHash: provedHash } : null;
    if (proved && existing && body.keep === 'existing') {
      // The other game stays: this device logs in to it and the guest's game is deleted, in one transaction
      const key = newDeviceKey();
      const joined = await store.joinExisting(guest.id, proved, hashDeviceKey(key));
      if (joined === 'CREDENTIALS_CHANGED') {
        sendError(res, 401, 'INVALID_CREDENTIALS', 'The password of this account just changed.');
        return;
      }
      if (joined === 'NOT_GUEST') {
        sendError(res, 400, 'INVALID_REQUEST', 'This account is already saved.');
        return;
      }
      setDeviceCookie(res, key);
      res.json(accountBody(existing));
      return;
    }
    // No conflict, or the guest's game stays and the other account is deleted
    const result = await store.linkGuest(guest.id, link, proved, now());
    if (result === 'CREDENTIALS_CHANGED') {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'The password of this account just changed.');
      return;
    }
    if (result === 'NOT_GUEST') {
      sendError(res, 400, 'INVALID_REQUEST', 'This account is already saved.');
      return;
    }
    if (result === 'USERNAME_TAKEN' || result === 'EMAIL_TAKEN') {
      const what = result === 'EMAIL_TAKEN' ? 'email' : 'username';
      sendError(res, 409, result, `This ${what} already has an account.`);
      return;
    }
    res.json(accountBody(result));
  });

  // "Delete account" (§6.5): the account, its save, its device keys and its place on the leaderboard go at once, and
  // the flag log keeps its rows without the account (ON DELETE SET NULL). The device keys go with the account, so
  // every device of it is signed out. The confirmation is the client's: this is what happens after it.
  router.delete('/account', requestLimit, authenticate, async (_req, res) => {
    await store.deleteAccount(accountOf(res).id);
    clearDeviceCookie(res);
    res.status(204).end();
  });

  // Log out (§1, PBI-43): this device forgets the account and its key stops working; the account's other devices stay
  // logged in. A guest cannot log out: its device key is the only way back to its game (§6.1-1), so the client offers
  // "Save account" instead
  router.post('/auth/logout', requestLimit, authenticate, async (_req, res) => {
    if (accountOf(res).guest) {
      sendError(res, 403, 'GUEST_NOT_ALLOWED', 'Save the account before logging out.');
      return;
    }
    await store.removeDeviceKey(hashDeviceKey(res.locals.deviceKey as string));
    clearDeviceCookie(res);
    res.status(204).end();
  });

  // Opening the game: a new session that makes every older one invalid (§6.2-1), with the offline earnings
  // since the server time of the last save added (§5.2)
  router.post('/session', requestLimit, authenticate, async (_req, res) => {
    const sessionId = randomUUID();
    const at = now();
    let offline: OfflineSummary | null = null;
    const stored = await store.startSession(accountOf(res).id, sessionId, at, (previous) => {
      const result = settleOffline(previous, at);
      offline = result.summary;
      return result.save;
    });
    setDeviceCookie(res, res.locals.deviceKey as string);
    const account = accountOf(res);
    const body: SessionResponse = {
      user: { id: account.id, username: account.username, guest: account.guest },
      sessionId,
      version: stored.version,
      savedAt: stored.savedAt.getTime(),
      save: stored.save,
      offline,
      flagged: account.flaggedAt !== null,
    };
    res.json(body);
  });

  // The checks in the order of docs/api.md: device key, body, session, version
  router.put('/save', requestLimit, authenticate, async (req, res) => {
    const parsed = putSaveRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not a valid PutSaveRequest.');
      return;
    }
    const { sessionId, baseVersion, save } = parsed.data;
    const at = now();
    // The plausibility check (§6.2-3, §6.2-4): a save above the limit is written all the same, and flags the account
    const check: SaveCheck = (previous) => {
      const elapsedSeconds = (at.getTime() - previous.savedAt.getTime()) / 1000;
      try {
        return { findings: checkSave(previous.save, save, elapsedSeconds), elapsedSeconds };
      } catch (error) {
        // A bug of ours, not of the player: the save is kept and nobody is flagged for it
        console.error('The plausibility check failed; the save is accepted without a flag:', error);
        return { findings: [], elapsedSeconds };
      }
    };
    const result = await store.writeSave(
      accountOf(res).id,
      sessionId,
      baseVersion,
      save,
      at,
      check,
    );
    if (result === 'SESSION_REPLACED') {
      sendError(res, 409, 'SESSION_REPLACED', 'The game was opened on another device.');
      return;
    }
    if (result === 'STALE_VERSION') {
      sendError(res, 409, 'STALE_VERSION', 'The save is older than the one on the server.');
      return;
    }
    const body: PutSaveResponse = {
      version: result.version,
      savedAt: result.savedAt.getTime(),
      flagged: result.flagged,
    };
    res.json(body);
  });

  const entryOf = (row: LeaderboardRow): LeaderboardEntry => ({
    rank: row.rank,
    username: row.username,
    level: playerLevelFromXp(row.xp),
    xp: row.xp,
  });
  // The global leaderboard (§6.3, PBI-31): the top of the list by total XP with the player's level, and the caller's own
  // entry. Any device may look, a guest too; a guest and a flagged account are not in the list, so their `me` is null.
  router.get('/leaderboard', requestLimit, authenticate, async (_req, res) => {
    const self = accountOf(res).id;
    const rows = await store.leaderboard(self, LEADERBOARD_SIZE);
    const own = rows.find((row) => row.id === self);
    const body: LeaderboardResponse = {
      entries: rows.filter((row) => row.position <= LEADERBOARD_SIZE).map(entryOf),
      me: own ? entryOf(own) : null,
    };
    // The list changes with every save and `me` is the caller's: nothing in between may keep it
    res.set('Cache-Control', 'no-store');
    res.json(body);
  });

  // Guests cannot add friends or see the friends leaderboard (§6.1-5)
  router.use(PERMANENT_ROUTES, authenticate, (_req, res, next) => {
    if (accountOf(res).guest) {
      sendError(res, 403, 'GUEST_NOT_ALLOWED', 'Save your account to use this.');
      return;
    }
    next();
  });

  // ---- Friends (§6.4, PBI-32): every route below is behind the guard above, so a guest gets 403 ----
  const profileOf = (row: PlayerRow): PlayerProfile => ({
    id: row.id,
    username: row.username,
    level: playerLevelFromXp(row.xp),
    prestigeCount: row.prestigeCount,
    maxChickenLevel: row.maxChickenLevel,
    achievements: row.achievements,
  });
  const isUuid = (value: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  const notFound = (res: Response, what: string) =>
    sendError(res, 404, 'NOT_FOUND', `No such ${what}.`);

  router.get('/friends', requestLimit, async (_req, res) => {
    const list = await store.listFriends(accountOf(res).id);
    const body: FriendsResponse = {
      friends: list.friends.map(profileOf),
      incoming: list.incoming,
      outgoing: list.outgoing,
    };
    res.set('Cache-Control', 'no-store');
    res.json(body);
  });

  // A request goes by username (ignoring case). Asking yourself, a friend, or someone you asked is a 400; so is asking
  // someone who has asked you (there is a request to accept); the limit of 100 is a 422
  router.post('/friends/requests', requestLimit, async (req, res) => {
    const parsed = friendRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'INVALID_REQUEST', 'The body is not a valid FriendRequestBody.');
      return;
    }
    const result = await store.sendFriendRequest(
      accountOf(res).id,
      usernameKey(parsed.data.username),
    );
    if (typeof result === 'object') {
      res.status(201).json(result);
      return;
    }
    switch (result) {
      case 'NOT_FOUND':
        notFound(res, 'player');
        return;
      case 'SELF':
        sendError(res, 400, 'INVALID_REQUEST', 'You cannot ask yourself.');
        return;
      case 'ALREADY_FRIENDS':
        sendError(res, 400, 'INVALID_REQUEST', 'You are friends already.');
        return;
      case 'ALREADY_ASKED':
        sendError(res, 400, 'INVALID_REQUEST', 'You asked this player already.');
        return;
      case 'THEY_ASKED':
        sendError(res, 400, 'INVALID_REQUEST', 'This player asked you: accept their request.');
        return;
      case 'FRIEND_LIMIT':
        sendError(
          res,
          422,
          'FRIEND_LIMIT',
          'You or the other player have 100 friends or requests.',
        );
        return;
    }
  });

  router.post('/friends/requests/:id/accept', requestLimit, async (req, res) => {
    const id = String(req.params.id);
    const result = isUuid(id)
      ? await store.acceptFriendRequest(accountOf(res).id, id)
      : 'NOT_FOUND';
    if (result === 'NOT_FOUND') {
      notFound(res, 'friend request');
      return;
    }
    if (result === 'FRIEND_LIMIT') {
      sendError(res, 422, 'FRIEND_LIMIT', 'You or the other player already have 100 friends.');
      return;
    }
    res.json(profileOf(result));
  });

  router.post('/friends/requests/:id/decline', requestLimit, async (req, res) => {
    const id = String(req.params.id);
    if (!isUuid(id) || !(await store.declineFriendRequest(accountOf(res).id, id))) {
      notFound(res, 'friend request');
      return;
    }
    res.status(204).end();
  });

  router.delete('/friends/:userId', requestLimit, async (req, res) => {
    const friendId = String(req.params.userId);
    if (!isUuid(friendId) || !(await store.removeFriend(accountOf(res).id, friendId))) {
      notFound(res, 'friend');
      return;
    }
    res.status(204).end();
  });

  // A profile by username: any saved account (a guest has no username, so there is none to find)
  router.get('/players/:username', requestLimit, async (req, res) => {
    const name = usernameSchema.safeParse(req.params.username);
    const player = name.success ? await store.findPlayer(usernameKey(name.data)) : null;
    if (!player) {
      notFound(res, 'player');
      return;
    }
    res.set('Cache-Control', 'no-store');
    res.json(profileOf(player));
  });

  // The same list as the global one, among the player and the friends: everyone is listed (101 at most)
  router.get('/leaderboard/friends', requestLimit, async (_req, res) => {
    const self = accountOf(res).id;
    const rows = await store.friendsLeaderboard(self);
    const own = rows.find((row) => row.id === self);
    const body: LeaderboardResponse = { entries: rows.map(entryOf), me: own ? entryOf(own) : null };
    res.set('Cache-Control', 'no-store');
    res.json(body);
  });

  return router;
}
