// What prisma-store.ts asks Prisma for, against a fake client. That the database itself enforces it (the
// transaction, FOR UPDATE, the unique device key) is tested against PostgreSQL in the integration tests (#240).
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './db.js';
import { Prisma } from './generated/prisma/client.js';
import { createPrismaStore, MAX_DEVICE_KEYS } from './prisma-store.js';

const NOW = new Date('2026-11-15T12:00:00Z');
/** When the save before it was stored */
const BEFORE = new Date('2026-11-15T11:59:45Z');
const ACCOUNT = { id: 'u1', guest: true, username: null, activeSessionId: 's1' };
const FIELDS = { id: true, guest: true, username: true, activeSessionId: true, flaggedAt: true };
const LOGIN = {
  email: 'ozan@example.com',
  username: 'Ozan',
  usernameKey: 'ozan',
  passwordHash: '$2b$10$hash',
};

function fakeDb({
  activeSessionId = 's1' as string | null,
  storedVersion = 3,
  flaggedAt = null as Date | null,
} = {}) {
  const tx = {
    user: { update: vi.fn().mockResolvedValue(undefined) },
    save: {
      update: vi.fn().mockResolvedValue({ version: 4, savedAt: NOW, data: newSave() }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ version: 3, savedAt: NOW, data: newSave() }),
      findUnique: vi
        .fn()
        .mockResolvedValue({ version: storedVersion, savedAt: BEFORE, data: newSave() }),
    },
    flagLog: {
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    $queryRaw: vi
      .fn()
      .mockResolvedValue(
        activeSessionId === undefined
          ? []
          : [{ active_session_id: activeSessionId, flagged_at: flaggedAt }],
      ),
  };
  const db = {
    user: {
      create: vi.fn().mockResolvedValue(ACCOUNT),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    deviceKey: {
      create: vi.fn().mockResolvedValue(undefined),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      findUnique: vi.fn().mockResolvedValue({ user: ACCOUNT }),
    },
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn((work: (t: typeof tx) => unknown) => work(tx)),
  };
  return { db, tx, store: createPrismaStore(db as unknown as Db) };
}

describe('the PostgreSQL account store', () => {
  it('creates a guest with its save at version 0 and only the hash of the key', async () => {
    const { db, store } = fakeDb();
    const save = newSave();
    expect(await store.createGuest('hash', save, NOW)).toEqual(ACCOUNT);
    expect(db.user.create).toHaveBeenCalledWith({
      data: {
        deviceKeys: { create: { hash: 'hash' } },
        save: { create: { version: 0, savedAt: NOW, data: save, xp: 0 } },
      },
      select: FIELDS,
    });
  });

  it('finds an account by the hash of its device key', async () => {
    const { db, store } = fakeDb();
    expect(await store.findByDeviceKey('hash')).toEqual(ACCOUNT);
    expect(db.deviceKey.findUnique).toHaveBeenCalledWith({
      where: { hash: 'hash' },
      select: { user: { select: FIELDS } },
    });
    db.deviceKey.findUnique.mockResolvedValue(null);
    expect(await store.findByDeviceKey('unknown')).toBeNull();
  });

  it('creates a password account with its device key and save, as a permanent account', async () => {
    const { db, store } = fakeDb();
    await store.createPasswordAccount('hash', LOGIN, newSave(), NOW);
    expect(db.user.create).toHaveBeenCalledWith({
      data: {
        guest: false,
        ...LOGIN,
        deviceKeys: { create: { hash: 'hash' } },
        save: { create: { version: 0, savedAt: NOW, data: newSave(), xp: 0 } },
      },
      select: FIELDS,
    });
  });

  it('answers EMAIL_TAKEN before USERNAME_TAKEN, before writing anything', async () => {
    const { db, store } = fakeDb();
    db.user.findUnique.mockResolvedValueOnce({ id: 'other' });
    expect(await store.createPasswordAccount('hash', LOGIN, newSave(), NOW)).toBe('EMAIL_TAKEN');
    db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'other' });
    expect(await store.createPasswordAccount('hash', LOGIN, newSave(), NOW)).toBe('USERNAME_TAKEN');
    expect(db.user.create).not.toHaveBeenCalled();
  });

  it('maps a unique index refusal of a sign-up at the same moment to the taken field', async () => {
    const { db, store } = fakeDb();
    db.user.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7',
      }),
    );
    // Free at the first check, taken when the insert ran
    db.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'other' });
    expect(await store.createPasswordAccount('hash', LOGIN, newSave(), NOW)).toBe('USERNAME_TAKEN');
    db.user.create.mockRejectedValue(new Error('connection lost'));
    db.user.findUnique.mockResolvedValue(null);
    await expect(store.createPasswordAccount('hash', LOGIN, newSave(), NOW)).rejects.toThrow(
      'connection lost',
    );
  });

  it('finds a login by email or username key, only for an account with a password', async () => {
    const { db, store } = fakeDb();
    db.user.findUnique.mockResolvedValueOnce({ ...ACCOUNT, passwordHash: '$2b$10$hash' });
    expect(await store.findForLogin({ usernameKey: 'ozan' })).toEqual({
      account: ACCOUNT,
      passwordHash: '$2b$10$hash',
    });
    expect(db.user.findUnique).toHaveBeenCalledWith({
      where: { usernameKey: 'ozan' },
      select: { ...FIELDS, passwordHash: true },
    });
    db.user.findUnique.mockResolvedValueOnce({ ...ACCOUNT, passwordHash: null });
    expect(await store.findForLogin({ email: 'guest@example.com' })).toBeNull();
    expect(await store.findForLogin({ email: 'nobody@example.com' })).toBeNull();
  });

  it('finds an account by its Google account ID', async () => {
    const { db, store } = fakeDb();
    db.user.findUnique.mockResolvedValueOnce(ACCOUNT);
    expect(await store.findByGoogleId('g1')).toEqual(ACCOUNT);
    expect(db.user.findUnique).toHaveBeenCalledWith({ where: { googleId: 'g1' }, select: FIELDS });
  });

  it('creates a Google account with only the Google account ID, its device key and its save', async () => {
    const { db, store } = fakeDb();
    const google = { googleId: 'g1', username: 'Hen', usernameKey: 'hen' };
    await store.createGoogleAccount('hash', google, newSave(), NOW);
    expect(db.user.create).toHaveBeenCalledWith({
      data: {
        guest: false,
        ...google,
        deviceKeys: { create: { hash: 'hash' } },
        save: { create: { version: 0, savedAt: NOW, data: newSave(), xp: 0 } },
      },
      select: FIELDS,
    });
  });

  it('answers GOOGLE_TAKEN, then USERNAME_TAKEN, and maps a unique index refusal', async () => {
    const { db, store } = fakeDb();
    const google = { googleId: 'g1', username: 'Hen', usernameKey: 'hen' };
    db.user.findUnique.mockResolvedValueOnce({ id: 'other' });
    expect(await store.createGoogleAccount('hash', google, newSave(), NOW)).toBe('GOOGLE_TAKEN');
    db.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'other' });
    expect(await store.createGoogleAccount('hash', google, newSave(), NOW)).toBe('USERNAME_TAKEN');
    db.user.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7',
      }),
    );
    db.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'other' });
    expect(await store.createGoogleAccount('hash', google, newSave(), NOW)).toBe('GOOGLE_TAKEN');
    db.user.create.mockRejectedValueOnce(new Error('connection lost'));
    db.user.findUnique.mockResolvedValue(null);
    await expect(store.createGoogleAccount('hash', google, newSave(), NOW)).rejects.toThrow(
      'connection lost',
    );
  });

  it('adds a device key to an account and forgets the oldest beyond the newest 20', async () => {
    const { db, store } = fakeDb();
    await store.addDeviceKey('u1', 'hash2');
    expect(db.deviceKey.create).toHaveBeenCalledWith({ data: { hash: 'hash2', userId: 'u1' } });
    expect(db.deviceKey.findMany).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      orderBy: { createdAt: 'desc' },
      skip: MAX_DEVICE_KEYS,
      select: { hash: true },
    });
    expect(db.deviceKey.deleteMany).not.toHaveBeenCalled();
    db.deviceKey.findMany.mockResolvedValue([{ hash: 'old1' }, { hash: 'old2' }]);
    await store.addDeviceKey('u1', 'hash3');
    expect(db.deviceKey.deleteMany).toHaveBeenCalledWith({
      where: { hash: { in: ['old1', 'old2'] } },
    });
  });

  it('starts a session in one transaction: new active session, save stored again with version + 1', async () => {
    const { db, tx, store } = fakeDb();
    expect(await store.startSession('u1', 's2', NOW)).toEqual({
      version: 4,
      savedAt: NOW,
      save: newSave(),
    });
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { activeSessionId: 's2', lastSeenAt: NOW },
    });
    expect(tx.save.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: { version: { increment: 1 }, savedAt: NOW, data: newSave(), xp: 0 },
    });
  });

  it('stores the save that `settle` returns for the locked save, with its XP for the leaderboard', async () => {
    const { tx, store } = fakeDb();
    const settle = vi.fn(() => ({ ...newSave(), eggs: 5, xp: 5 }));
    await store.startSession('u1', 's2', NOW, settle);
    expect(settle).toHaveBeenCalledExactlyOnceWith({ version: 3, savedAt: NOW, save: newSave() });
    expect(tx.save.findUniqueOrThrow).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    // The user row is locked by its update before the save is read
    expect(tx.user.update.mock.invocationCallOrder[0]).toBeLessThan(
      tx.save.findUniqueOrThrow.mock.invocationCallOrder[0]!,
    );
    expect(tx.save.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: {
        version: { increment: 1 },
        savedAt: NOW,
        data: { ...newSave(), eggs: 5, xp: 5 },
        xp: 5,
      },
    });
  });

  it('writes a save only on the active session and the stored version', async () => {
    const { tx, store } = fakeDb();
    const save = { ...newSave(), xp: 1.23e36 };
    expect(await store.writeSave('u1', 's1', 3, save, NOW)).toEqual({
      version: 4,
      savedAt: NOW,
      save,
      flagged: false,
    });
    const lock = (tx.$queryRaw.mock.calls[0]![0] as readonly string[]).join('?');
    expect(lock).toContain('FOR UPDATE');
    expect(tx.save.update).toHaveBeenCalledWith({
      where: { userId: 'u1' },
      data: { version: 4, savedAt: NOW, data: save, xp: 1.23e36 },
    });
    expect(tx.flagLog.createMany).not.toHaveBeenCalled();
  });

  it('answers SESSION_REPLACED before looking at the version', async () => {
    const { tx, store } = fakeDb({ activeSessionId: 's2' });
    expect(await store.writeSave('u1', 's1', 3, newSave(), NOW)).toBe('SESSION_REPLACED');
    expect(tx.save.update).not.toHaveBeenCalled();
  });

  it('answers STALE_VERSION when the stored save is not at the base version', async () => {
    const { tx, store } = fakeDb({ storedVersion: 5 });
    const check = vi.fn();
    expect(await store.writeSave('u1', 's1', 2, newSave(), NOW, check)).toBe('STALE_VERSION');
    expect(tx.save.update).not.toHaveBeenCalled();
    // A save that is turned away is not judged
    expect(check).not.toHaveBeenCalled();
  });

  it('refuses an oversized version after the session check without querying the integer column', async () => {
    const { tx, store } = fakeDb();
    expect(await store.writeSave('u1', 's1', 2 ** 31, newSave(), NOW)).toBe('STALE_VERSION');
    expect(tx.save.update).not.toHaveBeenCalled();
    expect(await store.writeSave('u1', 'old', 2 ** 31, newSave(), NOW)).toBe('SESSION_REPLACED');
  });

  it('asks the database once for the whole leaderboard, without guests and flagged accounts (PBI-31)', async () => {
    const { db, tx, store } = fakeDb();
    db.$queryRaw.mockResolvedValue([
      { id: 'u1', username: 'Hen_1', xp: 5e6, rank: 1, position: 1 },
    ]);
    expect(await store.leaderboard('u9', 100)).toEqual([
      { id: 'u1', username: 'Hen_1', xp: 5e6, rank: 1, position: 1 },
    ]);
    // One query, outside any transaction: the list, the ranks and the caller's own row come together (AC 1)
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    const [parts, ...values] = db.$queryRaw.mock.calls[0]! as [readonly string[], ...unknown[]];
    const sql = parts.join('?');
    expect(sql).toContain('RANK() OVER (ORDER BY s.xp DESC)');
    expect(sql).toContain('u.guest = false');
    expect(sql).toContain('u.flagged_at IS NULL');
    expect(values).toEqual([100, 'u9']);
  });

  describe('flagging (PBI-30)', () => {
    const findings = [
      { kind: 'egg-growth', claimed: 5_000, allowed: 100 },
      { kind: 'golden-eggs', claimed: 9, allowed: 2 },
    ] as const;
    const check = vi.fn().mockReturnValue({ findings, elapsedSeconds: 15 });

    it('judges the stored save under the lock, writes the save and one log row per finding, and flags once', async () => {
      const { tx, store } = fakeDb();
      const save = { ...newSave(), xp: 5_100 };
      const written = await store.writeSave('u1', 's1', 3, save, NOW, check);
      expect(written).toEqual({ version: 4, savedAt: NOW, save, flagged: true });
      // The check sees the save stored before, with the time it was stored
      expect(check).toHaveBeenCalledWith({ version: 3, savedAt: BEFORE, save: newSave() });
      expect(tx.save.update).toHaveBeenCalledOnce();
      expect(tx.flagLog.createMany).toHaveBeenCalledWith({
        data: [
          {
            userId: 'u1',
            createdAt: NOW,
            saveVersion: 4,
            reason: 'egg-growth',
            details: { claimed: 5_000, allowed: 100, elapsedSeconds: 15 },
          },
          {
            userId: 'u1',
            createdAt: NOW,
            saveVersion: 4,
            reason: 'golden-eggs',
            details: { claimed: 9, allowed: 2, elapsedSeconds: 15 },
          },
        ],
      });
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { lastSeenAt: NOW, flaggedAt: NOW },
      });
    });

    it('keeps the time of the first flag when the account is flagged already', async () => {
      const first = new Date('2026-11-01T00:00:00Z');
      const { tx, store } = fakeDb({ flaggedAt: first });
      const written = await store.writeSave('u1', 's1', 3, newSave(), NOW, check);
      expect(written).toMatchObject({ flagged: true });
      expect(tx.user.update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { lastSeenAt: NOW },
      });
      expect(tx.flagLog.createMany).toHaveBeenCalledOnce();
    });

    it('does not log again a balance that stays too high, but logs it with something new', async () => {
      const { tx, store } = fakeDb({ flaggedAt: new Date('2026-11-01T00:00:00Z') });
      tx.flagLog.findFirst.mockResolvedValue({ saveVersion: 3 });
      tx.flagLog.findMany.mockResolvedValue([{ reason: 'golden-eggs' }]);
      const golden = { kind: 'golden-eggs' as const, claimed: 9, allowed: 2 };
      const same = vi.fn().mockReturnValue({ findings: [golden], elapsedSeconds: 15 });
      await store.writeSave('u1', 's1', 3, newSave(), NOW, same);
      expect(tx.flagLog.findFirst).toHaveBeenCalledWith({
        where: { userId: 'u1' },
        orderBy: { saveVersion: 'desc' },
        select: { saveVersion: true },
      });
      expect(tx.flagLog.findMany).toHaveBeenCalledWith({
        where: { userId: 'u1', saveVersion: 3 },
        select: { reason: true },
      });
      expect(tx.flagLog.createMany).not.toHaveBeenCalled();
      // A new kind comes: the whole state of the save is logged
      const points = { kind: 'prestige-points' as const, claimed: 5, allowed: 0 };
      const more = vi.fn().mockReturnValue({ findings: [golden, points], elapsedSeconds: 15 });
      await store.writeSave('u1', 's1', 3, newSave(), NOW, more);
      expect(tx.flagLog.createMany.mock.calls[0]![0].data).toHaveLength(2);
    });

    it('reports a flagged account as flagged even when this save is fine', async () => {
      const { tx, store } = fakeDb({ flaggedAt: new Date('2026-11-01T00:00:00Z') });
      const fine = vi.fn().mockReturnValue({ findings: [], elapsedSeconds: 15 });
      expect(await store.writeSave('u1', 's1', 3, newSave(), NOW, fine)).toMatchObject({
        flagged: true,
      });
      expect(tx.flagLog.createMany).not.toHaveBeenCalled();
    });
  });
});

describe('removeDeviceKey (PBI-43)', () => {
  it('deletes only the key of this device', async () => {
    const { db } = fakeDb();
    await createPrismaStore(db as unknown as Db).removeDeviceKey('hash-1');
    expect(db.deviceKey.deleteMany).toHaveBeenCalledWith({ where: { hash: 'hash-1' } });
  });
});
