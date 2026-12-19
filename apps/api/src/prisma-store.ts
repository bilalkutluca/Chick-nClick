// The AccountStore in PostgreSQL (ADR 0001). Each write is one transaction, so two requests of the same account
// cannot both pass the session and version checks.
import {
  MAX_FRIENDS,
  saveGameSchema,
  type SaveGame,
  shouldLogAgain,
  type FindingKind,
} from '@chicken-farm/shared';
import type {
  Account,
  AccountStore,
  FlagLogEntry,
  FriendRequestRejection,
  FriendRequestRow,
  LeaderboardRow,
  PlayerRow,
  LinkCredentials,
  LinkRejection,
  ReplacedAccount,
  GoogleAccount,
  GoogleSignUpRejection,
  LoginName,
  PasswordAccount,
  SaveCheck,
  SaveRejection,
  SignUpRejection,
  StoredSave,
  WrittenSave,
} from './accounts.js';
import type { Db } from './db.js';
import { MAX_SAVE_VERSION } from './accounts.js';
import { Prisma } from './generated/prisma/client.js';

/** The newest device keys an account keeps; logging in on one more device forgets the oldest */
export const MAX_DEVICE_KEYS = 20;

const accountFields = {
  id: true,
  guest: true,
  username: true,
  activeSessionId: true,
  flaggedAt: true,
} as const;

/** What a profile shows of a player, read from the save document in the same query (§6.4) */
const PLAYER_COLUMNS = Prisma.sql`
  u.id::text AS id, u.username AS username, s.xp AS xp,
  COALESCE((s.data->>'prestigeCount')::int, 0) AS "prestigeCount",
  COALESCE((s.data->>'maxChickenLevel')::int, 1) AS "maxChickenLevel",
  CASE WHEN jsonb_typeof(s.data->'achievements') = 'array'
       THEN jsonb_array_length(s.data->'achievements') ELSE 0 END AS achievements`;

/** A unique index refused the row: two sign-ups with the same email or username at the same moment */
const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';

/**
 * The stored document went through saveGameSchema before it was written. If the schema gets stricter later, an old
 * save fails it: it is still returned (and logged), so the player is never locked out of their own game.
 */
const stored = (row: { version: number; savedAt: Date; data: unknown }): StoredSave => {
  const parsed = saveGameSchema.safeParse(row.data);
  if (!parsed.success)
    console.error('A stored save no longer passes saveGameSchema:', parsed.error.message);
  return {
    version: row.version,
    savedAt: row.savedAt,
    save: (parsed.success ? parsed.data : row.data) as SaveGame,
  };
};

async function trimDeviceKeys(db: Pick<Db, 'deviceKey'>, userId: string) {
  const old = await db.deviceKey.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    skip: MAX_DEVICE_KEYS,
    select: { hash: true },
  });
  if (old.length > 0)
    await db.deviceKey.deleteMany({ where: { hash: { in: old.map((key) => key.hash) } } });
}

export function createPrismaStore(db: Db): AccountStore {
  return {
    async issuePasswordReset(email, tokenHash, expiresAt) {
      return db.$transaction(async (tx) => {
        const [user] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM users WHERE email = ${email} AND password_hash IS NOT NULL FOR UPDATE`;
        if (!user) return false;
        await tx.passwordReset.upsert({
          where: { userId: user.id },
          create: { userId: user.id, tokenHash, expiresAt },
          update: { tokenHash, expiresAt },
        });
        return true;
      });
    },
    async consumePasswordReset(tokenHash, passwordHash, now) {
      return db.$transaction(async (tx) => {
        const reset = await tx.passwordReset.findUnique({ where: { tokenHash } });
        if (!reset) return false;
        // User first, then reset: same lock order as issuance and saves.
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${reset.userId}::uuid FOR UPDATE`;
        const consumed = await tx.passwordReset.deleteMany({
          where: { userId: reset.userId, tokenHash, expiresAt: { gt: now } },
        });
        if (!consumed.count) return false;
        await tx.user.update({
          where: { id: reset.userId },
          data: { passwordHash, activeSessionId: null },
        });
        await tx.deviceKey.deleteMany({ where: { userId: reset.userId } });
        return true;
      });
    },
    async createGuest(deviceKeyHash: string, save: SaveGame, now: Date): Promise<Account> {
      return db.user.create({
        data: {
          deviceKeys: { create: { hash: deviceKeyHash } },
          save: { create: { version: 0, savedAt: now, data: save, xp: save.xp } },
        },
        select: accountFields,
      });
    },

    async createPasswordAccount(
      deviceKeyHash: string,
      login: PasswordAccount,
      save: SaveGame,
      now: Date,
    ): Promise<Account | SignUpRejection> {
      const taken = async (): Promise<SignUpRejection | null> => {
        if (await db.user.findUnique({ where: { email: login.email }, select: { id: true } })) {
          return 'EMAIL_TAKEN';
        }
        const sameName = await db.user.findUnique({
          where: { usernameKey: login.usernameKey },
          select: { id: true },
        });
        return sameName ? 'USERNAME_TAKEN' : null;
      };
      const before = await taken();
      if (before) return before;
      try {
        return await db.user.create({
          data: {
            guest: false,
            ...login,
            deviceKeys: { create: { hash: deviceKeyHash } },
            save: { create: { version: 0, savedAt: now, data: save, xp: save.xp } },
          },
          select: accountFields,
        });
      } catch (error) {
        // The unique indexes are the real guard; the check above only gives the common case its answer early
        if (isUniqueViolation(error)) return (await taken()) ?? 'USERNAME_TAKEN';
        throw error;
      }
    },

    async findByGoogleId(googleId: string): Promise<Account | null> {
      return db.user.findUnique({ where: { googleId }, select: accountFields });
    },

    async createGoogleAccount(
      deviceKeyHash: string,
      google: GoogleAccount,
      save: SaveGame,
      now: Date,
    ): Promise<Account | GoogleSignUpRejection> {
      const taken = async (): Promise<GoogleSignUpRejection | null> => {
        const sameGoogle = await db.user.findUnique({
          where: { googleId: google.googleId },
          select: { id: true },
        });
        if (sameGoogle) return 'GOOGLE_TAKEN';
        const sameName = await db.user.findUnique({
          where: { usernameKey: google.usernameKey },
          select: { id: true },
        });
        return sameName ? 'USERNAME_TAKEN' : null;
      };
      const before = await taken();
      if (before) return before;
      try {
        return await db.user.create({
          data: {
            guest: false,
            ...google,
            deviceKeys: { create: { hash: deviceKeyHash } },
            save: { create: { version: 0, savedAt: now, data: save, xp: save.xp } },
          },
          select: accountFields,
        });
      } catch (error) {
        // The unique indexes are the real guard, as for password accounts
        if (isUniqueViolation(error)) return (await taken()) ?? 'USERNAME_TAKEN';
        throw error;
      }
    },

    async findForLogin(name: LoginName) {
      const user = await db.user.findUnique({
        where: name,
        select: { ...accountFields, passwordHash: true },
      });
      if (!user?.passwordHash) return null;
      const { passwordHash, ...account } = user;
      return { account, passwordHash };
    },

    async addPasswordDeviceKey(userId, deviceKeyHash, expectedHash) {
      return db.$transaction(async (tx) => {
        // Recovery takes this same lock: either this key is revoked by reset, or the old hash is rejected.
        const [user] = await tx.$queryRaw<
          { password_hash: string | null }[]
        >`SELECT password_hash FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
        if (!user || user.password_hash !== expectedHash) return false;
        await tx.deviceKey.create({ data: { hash: deviceKeyHash, userId } });
        await trimDeviceKeys(tx, userId);
        return true;
      });
    },
    async addDeviceKey(userId: string, deviceKeyHash: string): Promise<void> {
      await db.deviceKey.create({ data: { hash: deviceKeyHash, userId } });
      await trimDeviceKeys(db, userId);
    },

    async removeDeviceKey(deviceKeyHash: string): Promise<void> {
      await db.deviceKey.deleteMany({ where: { hash: deviceKeyHash } });
    },

    async findByDeviceKey(deviceKeyHash: string): Promise<Account | null> {
      const key = await db.deviceKey.findUnique({
        where: { hash: deviceKeyHash },
        select: { user: { select: accountFields } },
      });
      return key?.user ?? null;
    },

    async linkGuest(
      userId: string,
      link: LinkCredentials,
      replace: ReplacedAccount | null,
      now: Date,
    ): Promise<Account | LinkRejection> {
      const { kind, ...fields } = link;
      try {
        return await db.$transaction(async (tx) => {
          // FOR UPDATE: a second link of the same guest waits, then sees it is no longer a guest
          const [guest] = await tx.$queryRaw<{ guest: boolean }[]>`
            SELECT guest FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
          if (!guest?.guest) return 'NOT_GUEST' as const;
          if (replace) {
            // The proof (the password) must still be current: a reset in between takes the same lock
            const [other] = await tx.$queryRaw<{ password_hash: string | null }[]>`
              SELECT password_hash FROM users WHERE id = ${replace.userId}::uuid FOR UPDATE`;
            if (replace.passwordHash !== null && other?.password_hash !== replace.passwordHash) {
              return 'CREDENTIALS_CHANGED' as const;
            }
            await tx.user.deleteMany({ where: { id: replace.userId } });
          }
          return tx.user.update({
            where: { id: userId },
            data: { ...fields, guest: false, lastSeenAt: now },
            select: accountFields,
          });
        });
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // Find which value is taken, in the order the routes check them
        if (kind === 'password') {
          const sameEmail = await db.user.findUnique({
            where: { email: (fields as { email: string }).email },
            select: { id: true },
          });
          if (sameEmail) return 'EMAIL_TAKEN';
        }
        return 'USERNAME_TAKEN';
      }
    },

    async joinExisting(guestId: string, existing: ReplacedAccount, deviceKeyHash: string) {
      return db.$transaction(async (tx) => {
        const [user] = await tx.$queryRaw<{ password_hash: string | null }[]>`
          SELECT password_hash FROM users WHERE id = ${existing.userId}::uuid FOR UPDATE`;
        if (!user) return 'CREDENTIALS_CHANGED' as const;
        if (existing.passwordHash !== null && user.password_hash !== existing.passwordHash) {
          return 'CREDENTIALS_CHANGED' as const;
        }
        const deleted = await tx.user.deleteMany({ where: { id: guestId, guest: true } });
        if (deleted.count === 0) return 'NOT_GUEST' as const;
        await tx.deviceKey.create({ data: { hash: deviceKeyHash, userId: existing.userId } });
        await trimDeviceKeys(tx, existing.userId);
        return 'JOINED' as const;
      });
    },

    async saveXp(userId: string): Promise<number> {
      const save = await db.save.findUnique({ where: { userId }, select: { xp: true } });
      return save?.xp ?? 0;
    },

    async leaderboard(userId: string, size: number): Promise<LeaderboardRow[]> {
      // One query: the saves sorted by the index on xp, the guests and the flagged accounts left out, the rank for equal
      // XP and the unique position in the list, and the caller's own row even when it is below the top
      return db.$queryRaw<LeaderboardRow[]>`
        WITH ranked AS (
          SELECT u.id::text AS id, u.username AS username, s.xp AS xp,
                 RANK() OVER (ORDER BY s.xp DESC)::int AS rank,
                 ROW_NUMBER() OVER (ORDER BY s.xp DESC, u.username_key)::int AS position
          FROM saves s JOIN users u ON u.id = s.user_id
          WHERE u.guest = false AND u.flagged_at IS NULL AND u.username IS NOT NULL
        )
        SELECT id, username, xp, rank, position FROM ranked
        WHERE position <= ${size} OR id = ${userId}
        ORDER BY position`;
    },

    async findPlayer(usernameKey: string): Promise<PlayerRow | null> {
      const [row] = await db.$queryRaw<PlayerRow[]>(Prisma.sql`
        SELECT ${PLAYER_COLUMNS} FROM users u JOIN saves s ON s.user_id = u.id
        WHERE u.username_key = ${usernameKey} AND u.guest = false`);
      return row ?? null;
    },

    async listFriends(userId: string) {
      const [friends, incoming, outgoing] = await Promise.all([
        db.$queryRaw<PlayerRow[]>(Prisma.sql`
          SELECT ${PLAYER_COLUMNS} FROM friendships f
          JOIN users u ON u.id = f.friend_id JOIN saves s ON s.user_id = u.id
          WHERE f.user_id = ${userId}::uuid ORDER BY u.username_key`),
        db.$queryRaw<FriendRequestRow[]>`
          SELECT r.id::text AS id, u.username AS username FROM friend_requests r
          JOIN users u ON u.id = r.from_user_id
          WHERE r.to_user_id = ${userId}::uuid ORDER BY u.username_key`,
        db.$queryRaw<FriendRequestRow[]>`
          SELECT r.id::text AS id, u.username AS username FROM friend_requests r
          JOIN users u ON u.id = r.to_user_id
          WHERE r.from_user_id = ${userId}::uuid ORDER BY u.username_key`,
      ]);
      return { friends, incoming, outgoing };
    },

    async sendFriendRequest(
      fromUserId: string,
      toUsernameKey: string,
    ): Promise<FriendRequestRow | FriendRequestRejection> {
      return db.$transaction(async (tx) => {
        const [target] = await tx.$queryRaw<{ id: string; username: string }[]>`
          SELECT id::text AS id, username FROM users WHERE username_key = ${toUsernameKey} AND guest = false`;
        if (!target) return 'NOT_FOUND';
        if (target.id === fromUserId) return 'SELF';
        // Both players are locked in one fixed order, so two requests at the same moment cannot both pass the limit
        await tx.$queryRaw`
          SELECT id FROM users WHERE id IN (${fromUserId}::uuid, ${target.id}::uuid) ORDER BY id FOR UPDATE`;
        const friend = await tx.friendship.findUnique({
          where: { userId_friendId: { userId: fromUserId, friendId: target.id } },
        });
        if (friend) return 'ALREADY_FRIENDS';
        if (await tx.friendRequest.findFirst({ where: { fromUserId, toUserId: target.id } })) {
          return 'ALREADY_ASKED';
        }
        if (
          await tx.friendRequest.findFirst({
            where: { fromUserId: target.id, toUserId: fromUserId },
          })
        ) {
          return 'THEY_ASKED';
        }
        const [mine, theirs, open] = await Promise.all([
          tx.friendship.count({ where: { userId: fromUserId } }),
          tx.friendship.count({ where: { userId: target.id } }),
          tx.friendRequest.count({ where: { fromUserId } }),
        ]);
        if (mine >= MAX_FRIENDS || theirs >= MAX_FRIENDS || open >= MAX_FRIENDS)
          return 'FRIEND_LIMIT';
        const request = await tx.friendRequest.create({
          data: { fromUserId, toUserId: target.id },
          select: { id: true },
        });
        return { id: request.id, username: target.username };
      });
    },

    async acceptFriendRequest(userId: string, requestId: string) {
      return db.$transaction(async (tx) => {
        const found = await tx.friendRequest.findFirst({
          where: { id: requestId, toUserId: userId },
        });
        if (!found) return 'NOT_FOUND' as const;
        const from = found.fromUserId;
        await tx.$queryRaw`
          SELECT id FROM users WHERE id IN (${userId}::uuid, ${from}::uuid) ORDER BY id FOR UPDATE`;
        // Another accept of the same request may have won while this one waited for the lock
        if (!(await tx.friendRequest.findFirst({ where: { id: requestId, toUserId: userId } }))) {
          return 'NOT_FOUND' as const;
        }
        const [mine, theirs] = await Promise.all([
          tx.friendship.count({ where: { userId } }),
          tx.friendship.count({ where: { userId: from } }),
        ]);
        if (mine >= MAX_FRIENDS || theirs >= MAX_FRIENDS) return 'FRIEND_LIMIT' as const;
        await tx.friendship.createMany({
          data: [
            { userId, friendId: from },
            { userId: from, friendId: userId },
          ],
        });
        await tx.friendRequest.delete({ where: { id: requestId } });
        const [row] = await tx.$queryRaw<PlayerRow[]>(Prisma.sql`
          SELECT ${PLAYER_COLUMNS} FROM users u JOIN saves s ON s.user_id = u.id WHERE u.id = ${from}::uuid`);
        return row!;
      });
    },

    async declineFriendRequest(userId: string, requestId: string) {
      const deleted = await db.friendRequest.deleteMany({
        where: { id: requestId, toUserId: userId },
      });
      return deleted.count > 0;
    },

    async removeFriend(userId: string, friendId: string) {
      const deleted = await db.friendship.deleteMany({
        where: {
          OR: [
            { userId, friendId },
            { userId: friendId, friendId: userId },
          ],
        },
      });
      return deleted.count > 0;
    },

    async friendsLeaderboard(userId: string): Promise<LeaderboardRow[]> {
      return db.$queryRaw<LeaderboardRow[]>`
        WITH circle AS (
          SELECT ${userId}::uuid AS id
          UNION SELECT friend_id FROM friendships WHERE user_id = ${userId}::uuid
        ), ranked AS (
          SELECT u.id::text AS id, u.username AS username, s.xp AS xp,
                 RANK() OVER (ORDER BY s.xp DESC)::int AS rank,
                 ROW_NUMBER() OVER (ORDER BY s.xp DESC, u.username_key)::int AS position
          FROM circle c JOIN users u ON u.id = c.id JOIN saves s ON s.user_id = u.id
          WHERE u.guest = false AND u.flagged_at IS NULL AND u.username IS NOT NULL
        )
        SELECT id, username, xp, rank, position FROM ranked ORDER BY position`;
    },

    async listFlagLogs(userId: string | null): Promise<FlagLogEntry[]> {
      const rows = await db.flagLog.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { saveVersion: 'desc' }],
      });
      return rows.map((row) => ({
        userId: row.userId,
        saveVersion: row.saveVersion,
        reason: row.reason as FlagLogEntry['reason'],
        details: row.details as FlagLogEntry['details'],
        createdAt: row.createdAt,
      }));
    },

    async deleteAccount(userId: string): Promise<void> {
      // The save, device keys and reset tokens go with it (ON DELETE CASCADE); the flag log rows stay without the
      // account (ON DELETE SET NULL, §6.5)
      await db.user.deleteMany({ where: { id: userId } });
    },

    async deleteStaleGuests(seenBefore: Date): Promise<number> {
      const deleted = await db.user.deleteMany({
        where: { guest: true, lastSeenAt: { lt: seenBefore } },
      });
      return deleted.count;
    },

    async startSession(
      userId: string,
      sessionId: string,
      now: Date,
      settle: (previous: StoredSave) => SaveGame = (previous) => previous.save,
    ): Promise<StoredSave> {
      return db.$transaction(async (tx) => {
        // The update locks the user row, which every save and session start locks too (writeSave): the offline
        // earnings are measured from a saved_at that no other request can change before this one is stored
        await tx.user.update({
          where: { id: userId },
          data: { activeSessionId: sessionId, lastSeenAt: now },
        });
        const save = settle(stored(await tx.save.findUniqueOrThrow({ where: { userId } })));
        const row = await tx.save.update({
          where: { userId },
          data: { version: { increment: 1 }, savedAt: now, data: save, xp: save.xp },
        });
        return stored(row);
      });
    },

    async writeSave(
      userId: string,
      sessionId: string,
      baseVersion: number,
      save: SaveGame,
      now: Date,
      check?: SaveCheck,
    ): Promise<WrittenSave | SaveRejection> {
      return db.$transaction(async (tx) => {
        // FOR UPDATE: a POST /api/session of another device waits until this save is written or rejected
        const [user] = await tx.$queryRaw<
          { active_session_id: string | null; flagged_at: Date | null }[]
        >`SELECT active_session_id, flagged_at FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
        if (user?.active_session_id !== sessionId) return 'SESSION_REPLACED';
        // Check after the locked session, before sending an out-of-range integer to PostgreSQL.
        if (baseVersion > MAX_SAVE_VERSION) return 'STALE_VERSION';
        // Every writer of this save holds the user's lock, so this is the save the new one follows
        const previous = await tx.save.findUnique({ where: { userId } });
        if (previous?.version !== baseVersion) return 'STALE_VERSION';
        const verdict = check?.(stored(previous));
        await tx.save.update({
          where: { userId },
          data: { version: baseVersion + 1, savedAt: now, data: save, xp: save.xp },
        });
        const findings = verdict?.findings ?? [];
        const firstFlag = findings.length > 0 && user.flagged_at === null;
        // An account flagged already logs again only what is new (shouldLogAgain)
        let log = findings.length > 0;
        if (log && !firstFlag) {
          const last = await tx.flagLog.findFirst({
            where: { userId },
            orderBy: { saveVersion: 'desc' },
            select: { saveVersion: true },
          });
          const lastKinds = last
            ? await tx.flagLog.findMany({
                where: { userId, saveVersion: last.saveVersion },
                select: { reason: true },
              })
            : [];
          log = shouldLogAgain(
            findings,
            lastKinds.map((row) => row.reason as FindingKind),
          );
        }
        if (log) {
          await tx.flagLog.createMany({
            data: findings.map((finding) => ({
              userId,
              createdAt: now,
              saveVersion: baseVersion + 1,
              reason: finding.kind,
              details: {
                claimed: finding.claimed,
                allowed: finding.allowed,
                elapsedSeconds: verdict?.elapsedSeconds ?? 0,
              },
            })),
          });
        }
        // A save means the game is open: the guest cleanup counts it as seen (§6.1-6)
        await tx.user.update({
          where: { id: userId },
          data: { lastSeenAt: now, ...(firstFlag ? { flaggedAt: now } : {}) },
        });
        return {
          version: baseVersion + 1,
          savedAt: now,
          save,
          flagged: user.flagged_at !== null || findings.length > 0,
        };
      });
    },
  };
}
