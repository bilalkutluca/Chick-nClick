// The AccountStore in memory: for the unit tests, and for `npm run dev` without DATABASE_URL (nothing survives a
// restart). It follows the same rules as the PostgreSQL store (prisma-store.ts).
import { randomUUID } from 'node:crypto';
import { MAX_FRIENDS, isResetUnexpired, shouldLogAgain } from '@chicken-farm/shared';
import type { SaveGame } from '@chicken-farm/shared';
import { MAX_SAVE_VERSION } from './accounts.js';
import type {
  Account,
  AccountStore,
  LinkCredentials,
  LinkRejection,
  ReplacedAccount,
  GoogleAccount,
  FlagLogEntry,
  FriendRequestRejection,
  FriendRequestRow,
  GoogleSignUpRejection,
  LeaderboardRow,
  LoginName,
  PasswordAccount,
  PlayerRow,
  SaveCheck,
  SaveRejection,
  SignUpRejection,
  StoredSave,
  WrittenSave,
} from './accounts.js';

interface Row {
  account: Account;
  login: PasswordAccount | null;
  googleId?: string;
  stored: StoredSave;
  /** When the game was last opened (§6.1-6); a new row counts as seen when it was made */
  lastSeenAt?: Date;
}

export function createMemoryStore(): AccountStore {
  const rows = new Map<string, Row>();
  /** device key hash → user id */
  const keys = new Map<string, string>();
  const row = (userId: string): Row => {
    const found = rows.get(userId);
    if (!found) throw new Error(`No account ${userId}`);
    return found;
  };
  const copy = (stored: StoredSave): StoredSave => structuredClone(stored);
  /** Password and Google accounts share one set of usernames, compared in lower case (§6.1) */
  const nameTaken = (key: string) =>
    [...rows.values()].some((r) => r.account.username?.toLowerCase() === key);

  const resets = new Map<string, { userId: string; expiresAt: Date }>();
  const flagLogs: FlagLogEntry[] = [];
  /** friendships: user id → the ids of the friends (both sides are kept, as in the database) */
  const friends = new Map<string, Set<string>>();
  const requests: { id: string; from: string; to: string }[] = [];
  const friendsOf = (userId: string) => friends.get(userId) ?? new Set<string>();
  const befriend = (a: string, b: string) => {
    friends.set(a, friendsOf(a).add(b));
    friends.set(b, friendsOf(b).add(a));
  };
  const playerOf = (found: Row): PlayerRow => ({
    id: found.account.id,
    username: found.account.username!,
    xp: found.stored.save.xp,
    prestigeCount: found.stored.save.prestigeCount,
    maxChickenLevel: found.stored.save.maxChickenLevel,
    achievements: found.stored.save.achievements.length,
  });
  const byName = (a: { username: string }, b: { username: string }) =>
    a.username.toLowerCase().localeCompare(b.username.toLowerCase());
  const permanentByKey = (key: string) =>
    [...rows.values()].find((r) => !r.account.guest && r.account.username?.toLowerCase() === key);
  const removeRow = (userId: string) => {
    rows.delete(userId);
    // The requests and the friendships of the account go with it (ON DELETE CASCADE, §6.5)
    for (let i = requests.length - 1; i >= 0; i--) {
      if (requests[i]!.from === userId || requests[i]!.to === userId) requests.splice(i, 1);
    }
    for (const other of friendsOf(userId)) friendsOf(other).delete(userId);
    friends.delete(userId);
    // The flag log keeps its rows and loses the account, as ON DELETE SET NULL does in PostgreSQL
    for (const entry of flagLogs) if (entry.userId === userId) entry.userId = null;
    for (const [hash, owner] of keys) if (owner === userId) keys.delete(hash);
  };
  /** Whether the proved password hash is still the account's (null: proved with Google) */
  const stillProved = (existing: ReplacedAccount) => {
    const other = rows.get(existing.userId);
    return (
      !!other &&
      (existing.passwordHash === null || other.login?.passwordHash === existing.passwordHash)
    );
  };
  return {
    async issuePasswordReset(email, tokenHash, expiresAt) {
      const found = [...rows.values()].find((r) => r.login?.email === email);
      if (!found) return false;
      for (const [hash, reset] of resets)
        if (reset.userId === found.account.id) resets.delete(hash);
      resets.set(tokenHash, { userId: found.account.id, expiresAt });
      return true;
    },
    async consumePasswordReset(tokenHash, passwordHash, now) {
      const reset = resets.get(tokenHash);
      if (!reset || !isResetUnexpired(reset.expiresAt.getTime(), now.getTime())) return false;
      const found = row(reset.userId);
      if (!found.login) return false;
      found.login.passwordHash = passwordHash;
      found.account.activeSessionId = null;
      for (const [hash, id] of keys) if (id === reset.userId) keys.delete(hash);
      for (const [hash, item] of resets) if (item.userId === reset.userId) resets.delete(hash);
      return true;
    },
    async createGuest(deviceKeyHash: string, save: SaveGame, now: Date) {
      const account: Account = {
        id: randomUUID(),
        guest: true,
        username: null,
        activeSessionId: null,
        flaggedAt: null,
      };
      rows.set(account.id, { account, login: null, stored: { version: 0, savedAt: now, save } });
      keys.set(deviceKeyHash, account.id);
      return { ...account };
    },
    async createPasswordAccount(
      deviceKeyHash: string,
      login: PasswordAccount,
      save: SaveGame,
      now: Date,
    ): Promise<Account | SignUpRejection> {
      const logins = [...rows.values()].map((r) => r.login);
      if (logins.some((l) => l?.email === login.email)) return 'EMAIL_TAKEN';
      if (nameTaken(login.usernameKey)) return 'USERNAME_TAKEN';
      const account: Account = {
        id: randomUUID(),
        guest: false,
        username: login.username,
        activeSessionId: null,
        flaggedAt: null,
      };
      rows.set(account.id, {
        account,
        login: { ...login },
        stored: { version: 0, savedAt: now, save },
      });
      keys.set(deviceKeyHash, account.id);
      return { ...account };
    },
    async findByGoogleId(googleId: string) {
      for (const found of rows.values()) {
        if (found.googleId === googleId) return { ...found.account };
      }
      return null;
    },
    async createGoogleAccount(
      deviceKeyHash: string,
      google: GoogleAccount,
      save: SaveGame,
      now: Date,
    ): Promise<Account | GoogleSignUpRejection> {
      const all = [...rows.values()];
      if (all.some((r) => r.googleId === google.googleId)) return 'GOOGLE_TAKEN';
      if (nameTaken(google.usernameKey)) return 'USERNAME_TAKEN';
      const account: Account = {
        id: randomUUID(),
        guest: false,
        username: google.username,
        activeSessionId: null,
        flaggedAt: null,
      };
      rows.set(account.id, {
        account,
        login: null,
        googleId: google.googleId,
        stored: { version: 0, savedAt: now, save },
      });
      keys.set(deviceKeyHash, account.id);
      return { ...account };
    },
    async findForLogin(name: LoginName) {
      for (const { account, login } of rows.values()) {
        const match =
          'email' in name ? login?.email === name.email : login?.usernameKey === name.usernameKey;
        if (login && match) return { account: { ...account }, passwordHash: login.passwordHash };
      }
      return null;
    },
    async addPasswordDeviceKey(userId, deviceKeyHash, expectedHash) {
      const found = row(userId);
      if (found.login?.passwordHash !== expectedHash) return false;
      keys.set(deviceKeyHash, userId);
      return true;
    },
    async addDeviceKey(userId: string, deviceKeyHash: string) {
      row(userId);
      keys.set(deviceKeyHash, userId);
    },
    async findByDeviceKey(deviceKeyHash: string) {
      const userId = keys.get(deviceKeyHash);
      const found = userId ? rows.get(userId) : undefined;
      return found ? { ...found.account } : null;
    },
    async linkGuest(
      userId: string,
      link: LinkCredentials,
      replace: ReplacedAccount | null,
      now: Date,
    ): Promise<Account | LinkRejection> {
      const found = rows.get(userId);
      if (!found?.account.guest) return 'NOT_GUEST';
      if (replace && !stillProved(replace)) return 'CREDENTIALS_CHANGED';
      const replaceUserId = replace?.userId ?? null;
      const others = [...rows.entries()].filter(([id]) => id !== userId && id !== replaceUserId);
      if (link.kind === 'password' && others.some(([, r]) => r.login?.email === link.email)) {
        return 'EMAIL_TAKEN';
      }
      if (others.some(([, r]) => r.account.username?.toLowerCase() === link.usernameKey)) {
        return 'USERNAME_TAKEN';
      }
      if (replaceUserId) removeRow(replaceUserId);
      found.account = { ...found.account, guest: false, username: link.username };
      found.lastSeenAt = now;
      if (link.kind === 'password') {
        const { email, username, usernameKey, passwordHash } = link;
        found.login = { email, username, usernameKey, passwordHash };
      } else {
        found.googleId = link.googleId;
      }
      return { ...found.account };
    },
    async joinExisting(guestId: string, existing: ReplacedAccount, deviceKeyHash: string) {
      if (!stillProved(existing)) return 'CREDENTIALS_CHANGED' as const;
      if (!rows.get(guestId)?.account.guest) return 'NOT_GUEST' as const;
      removeRow(guestId);
      keys.set(deviceKeyHash, existing.userId);
      return 'JOINED' as const;
    },
    async saveXp(userId: string) {
      return rows.get(userId)?.stored.save.xp ?? 0;
    },
    async removeDeviceKey(deviceKeyHash: string) {
      keys.delete(deviceKeyHash);
    },
    async deleteAccount(userId: string) {
      removeRow(userId);
    },
    async deleteStaleGuests(seenBefore: Date) {
      let count = 0;
      for (const [id, r] of [...rows.entries()]) {
        const seen = r.lastSeenAt ?? r.stored.savedAt;
        if (r.account.guest && seen < seenBefore) {
          removeRow(id);
          count += 1;
        }
      }
      return count;
    },
    async startSession(
      userId: string,
      sessionId: string,
      now: Date,
      settle: (previous: StoredSave) => SaveGame = (previous) => previous.save,
    ) {
      const found = row(userId);
      found.lastSeenAt = now;
      found.account.activeSessionId = sessionId;
      const save = settle(copy(found.stored));
      found.stored = copy({ version: found.stored.version + 1, savedAt: now, save });
      return copy(found.stored);
    },
    async writeSave(
      userId: string,
      sessionId: string,
      baseVersion: number,
      save: SaveGame,
      now: Date,
      check?: SaveCheck,
    ): Promise<WrittenSave | SaveRejection> {
      const found = row(userId);
      if (found.account.activeSessionId !== sessionId) return 'SESSION_REPLACED';
      if (baseVersion > MAX_SAVE_VERSION || found.stored.version !== baseVersion)
        return 'STALE_VERSION';
      const verdict = check?.(copy(found.stored));
      found.stored = copy({ version: baseVersion + 1, savedAt: now, save });
      const findings = verdict?.findings ?? [];
      // An account flagged already logs again only what is new, as in PostgreSQL (shouldLogAgain)
      const own = flagLogs.filter((row) => row.userId === userId);
      const lastVersion = Math.max(-1, ...own.map((row) => row.saveVersion));
      const lastKinds = own
        .filter((row) => row.saveVersion === lastVersion)
        .map((row) => row.reason);
      const log =
        findings.length > 0 &&
        (found.account.flaggedAt === null || shouldLogAgain(findings, lastKinds));
      if (findings.length > 0) found.account.flaggedAt ??= now;
      for (const finding of log ? findings : []) {
        flagLogs.push({
          userId,
          saveVersion: baseVersion + 1,
          reason: finding.kind,
          details: {
            claimed: finding.claimed,
            allowed: finding.allowed,
            elapsedSeconds: verdict?.elapsedSeconds ?? 0,
          },
          createdAt: now,
        });
      }
      return { ...copy(found.stored), flagged: found.account.flaggedAt !== null };
    },
    async leaderboard(userId: string, size: number): Promise<LeaderboardRow[]> {
      const eligible = [...rows.values()]
        .filter(
          (r) => !r.account.guest && r.account.flaggedAt === null && r.account.username !== null,
        )
        .map((r) => ({ id: r.account.id, username: r.account.username!, xp: r.stored.save.xp }))
        .sort(
          (a, b) => b.xp - a.xp || a.username.toLowerCase().localeCompare(b.username.toLowerCase()),
        );
      return eligible
        .map((player, index) => ({
          ...player,
          // Equal XP shares the rank of the first of them
          rank: eligible.findIndex((other) => other.xp === player.xp) + 1,
          position: index + 1,
        }))
        .filter((row) => row.position <= size || row.id === userId);
    },
    async findPlayer(usernameKey: string) {
      const found = permanentByKey(usernameKey);
      return found ? playerOf(found) : null;
    },
    async listFriends(userId: string) {
      const named = (id: string): FriendRequestRow => ({
        id: '',
        username: row(id).account.username!,
      });
      return {
        friends: [...friendsOf(userId)].map((id) => playerOf(row(id))).sort(byName),
        incoming: requests
          .filter((r) => r.to === userId)
          .map((r) => ({ ...named(r.from), id: r.id }))
          .sort(byName),
        outgoing: requests
          .filter((r) => r.from === userId)
          .map((r) => ({ ...named(r.to), id: r.id }))
          .sort(byName),
      };
    },
    async sendFriendRequest(
      fromUserId: string,
      toUsernameKey: string,
    ): Promise<FriendRequestRow | FriendRequestRejection> {
      const target = permanentByKey(toUsernameKey);
      if (!target) return 'NOT_FOUND';
      const to = target.account.id;
      if (to === fromUserId) return 'SELF';
      if (friendsOf(fromUserId).has(to)) return 'ALREADY_FRIENDS';
      if (requests.some((r) => r.from === fromUserId && r.to === to)) return 'ALREADY_ASKED';
      if (requests.some((r) => r.from === to && r.to === fromUserId)) return 'THEY_ASKED';
      const open = requests.filter((r) => r.from === fromUserId).length;
      if (
        friendsOf(fromUserId).size >= MAX_FRIENDS ||
        friendsOf(to).size >= MAX_FRIENDS ||
        open >= MAX_FRIENDS
      ) {
        return 'FRIEND_LIMIT';
      }
      const request = { id: randomUUID(), from: fromUserId, to };
      requests.push(request);
      return { id: request.id, username: target.account.username! };
    },
    async acceptFriendRequest(userId: string, requestId: string) {
      const index = requests.findIndex((r) => r.id === requestId && r.to === userId);
      if (index === -1) return 'NOT_FOUND' as const;
      const { from } = requests[index]!;
      if (friendsOf(userId).size >= MAX_FRIENDS || friendsOf(from).size >= MAX_FRIENDS) {
        return 'FRIEND_LIMIT' as const;
      }
      requests.splice(index, 1);
      befriend(userId, from);
      return playerOf(row(from));
    },
    async declineFriendRequest(userId: string, requestId: string) {
      const index = requests.findIndex((r) => r.id === requestId && r.to === userId);
      if (index === -1) return false;
      requests.splice(index, 1);
      return true;
    },
    async removeFriend(userId: string, friendId: string) {
      if (!friendsOf(userId).has(friendId)) return false;
      friendsOf(userId).delete(friendId);
      friendsOf(friendId).delete(userId);
      return true;
    },
    async friendsLeaderboard(userId: string): Promise<LeaderboardRow[]> {
      const eligible = [userId, ...friendsOf(userId)]
        .map((id) => row(id))
        .filter(
          (r) => !r.account.guest && r.account.flaggedAt === null && r.account.username !== null,
        )
        .map((r) => ({ id: r.account.id, username: r.account.username!, xp: r.stored.save.xp }))
        .sort((a, b) => b.xp - a.xp || byName(a, b));
      return eligible.map((player, index) => ({
        ...player,
        rank: eligible.findIndex((other) => other.xp === player.xp) + 1,
        position: index + 1,
      }));
    },
    async listFlagLogs(userId: string | null) {
      return flagLogs
        .filter((entry) => entry.userId === userId)
        .map((entry) => structuredClone(entry))
        .reverse();
    },
  };
}
