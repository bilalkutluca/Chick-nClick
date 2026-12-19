// What the PBI-28 methods of prisma-store.ts ask Prisma for, against a fake client. That PostgreSQL enforces it (one
// transaction, row locks, unique email and username, cascading deletes) is tested in the integration tests (#311).
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './db.js';
import { Prisma } from './generated/prisma/client.js';
import { createPrismaStore } from './prisma-store.js';

const NOW = new Date('2026-11-19T12:00:00Z');
const FIELDS = { id: true, guest: true, username: true, activeSessionId: true, flaggedAt: true };
const PASSWORD = {
  kind: 'password' as const,
  email: 'hen@example.com',
  passwordHash: '$2b$10$hash',
  username: 'Hen',
  usernameKey: 'hen',
};
const GOOGLE = { kind: 'google' as const, googleId: 'G', username: 'Hen', usernameKey: 'hen' };
const unique = () =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '7',
  });
const sql = (call: unknown[]) => (call[0] as readonly string[]).join('?');

/** `rows` answers the locking SELECTs in order: first the guest row, then the other account's row */
function fakeDb(rows: unknown[][] = [[{ guest: true }], [{ password_hash: 'proved' }]]) {
  const tx = {
    $queryRaw: vi.fn(),
    user: {
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi
        .fn()
        .mockResolvedValue({ id: 'g1', guest: false, username: 'Hen', activeSessionId: null }),
    },
    deviceKey: {
      create: vi.fn().mockResolvedValue(undefined),
      findMany: vi.fn().mockResolvedValue([]),
      deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
  };
  for (const r of rows) tx.$queryRaw.mockResolvedValueOnce(r);
  const db = {
    user: {
      findUnique: vi.fn().mockResolvedValue(null),
      deleteMany: vi.fn().mockResolvedValue({ count: 2 }),
    },
    save: { findUnique: vi.fn().mockResolvedValue({ xp: 3000 }) },
    $transaction: vi.fn((work: (t: typeof tx) => unknown) => work(tx)),
  };
  return { db, tx, store: createPrismaStore(db as unknown as Db) };
}

describe('linking a guest in PostgreSQL (PBI-28)', () => {
  it('locks the guest row and turns it into a permanent account, without copying anything', async () => {
    const { tx, store } = fakeDb();
    await store.linkGuest('g1', PASSWORD, null, NOW);
    expect(sql(tx.$queryRaw.mock.calls[0]!)).toContain('FOR UPDATE');
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'g1' },
      data: {
        email: 'hen@example.com',
        passwordHash: '$2b$10$hash',
        username: 'Hen',
        usernameKey: 'hen',
        guest: false,
        lastSeenAt: NOW,
      },
      select: FIELDS,
    });
  });

  it('deletes the other account in the same transaction when its proved password is still current', async () => {
    const { db, tx, store } = fakeDb();
    await store.linkGuest('g1', PASSWORD, { userId: 'u9', passwordHash: 'proved' }, NOW);
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(sql(tx.$queryRaw.mock.calls[1]!)).toContain('FOR UPDATE');
    expect(tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: 'u9' } });
    expect(tx.user.update).toHaveBeenCalled();
  });

  it('answers CREDENTIALS_CHANGED and deletes nothing when the password changed after the check', async () => {
    const { tx, store } = fakeDb([[{ guest: true }], [{ password_hash: 'reset since' }]]);
    const result = await store.linkGuest(
      'g1',
      PASSWORD,
      { userId: 'u9', passwordHash: 'proved' },
      NOW,
    );
    expect(result).toBe('CREDENTIALS_CHANGED');
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('deletes a Google account without a password check (the Google token is the proof)', async () => {
    const { tx, store } = fakeDb([[{ guest: true }], [{ password_hash: null }]]);
    await store.linkGuest('g1', GOOGLE, { userId: 'u9', passwordHash: null }, NOW);
    expect(tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: 'u9' } });
  });

  it('refuses an account that is no longer a guest, before deleting anything', async () => {
    const { tx, store } = fakeDb([[{ guest: false }]]);
    expect(
      await store.linkGuest('g1', PASSWORD, { userId: 'u9', passwordHash: 'proved' }, NOW),
    ).toBe('NOT_GUEST');
    expect(tx.user.deleteMany).not.toHaveBeenCalled();
  });

  it('maps a unique index refusal to the taken email, else the username', async () => {
    const { db, tx, store } = fakeDb([]);
    tx.$queryRaw.mockResolvedValue([{ guest: true }]);
    tx.user.update.mockRejectedValue(unique());
    db.user.findUnique.mockResolvedValueOnce({ id: 'other' });
    expect(await store.linkGuest('g1', PASSWORD, null, NOW)).toBe('EMAIL_TAKEN');
    db.user.findUnique.mockResolvedValueOnce(null);
    expect(await store.linkGuest('g1', PASSWORD, null, NOW)).toBe('USERNAME_TAKEN');
    expect(await store.linkGuest('g1', GOOGLE, null, NOW)).toBe('USERNAME_TAKEN');
    tx.user.update.mockRejectedValue(new Error('connection lost'));
    await expect(store.linkGuest('g1', PASSWORD, null, NOW)).rejects.toThrow('connection lost');
  });
});

describe('keeping the existing game in PostgreSQL (PBI-28)', () => {
  it('checks the proof, deletes only a guest and adds the device key, in one transaction', async () => {
    const { db, tx, store } = fakeDb([[{ password_hash: 'proved' }]]);
    expect(await store.joinExisting('g1', { userId: 'u9', passwordHash: 'proved' }, 'k')).toBe(
      'JOINED',
    );
    expect(db.$transaction).toHaveBeenCalledOnce();
    expect(sql(tx.$queryRaw.mock.calls[0]!)).toContain('FOR UPDATE');
    expect(tx.user.deleteMany).toHaveBeenCalledWith({ where: { id: 'g1', guest: true } });
    expect(tx.deviceKey.create).toHaveBeenCalledWith({ data: { hash: 'k', userId: 'u9' } });
  });

  it('refuses a changed password, a missing account and a guest that was linked meanwhile', async () => {
    const changed = fakeDb([[{ password_hash: 'reset since' }]]);
    expect(
      await changed.store.joinExisting('g1', { userId: 'u9', passwordHash: 'proved' }, 'k'),
    ).toBe('CREDENTIALS_CHANGED');
    expect(changed.tx.user.deleteMany).not.toHaveBeenCalled();
    const gone = fakeDb([[]]);
    expect(await gone.store.joinExisting('g1', { userId: 'u9', passwordHash: null }, 'k')).toBe(
      'CREDENTIALS_CHANGED',
    );
    const linked = fakeDb([[{ password_hash: null }]]);
    linked.tx.user.deleteMany.mockResolvedValue({ count: 0 });
    expect(await linked.store.joinExisting('g1', { userId: 'u9', passwordHash: null }, 'k')).toBe(
      'NOT_GUEST',
    );
    expect(linked.tx.deviceKey.create).not.toHaveBeenCalled();
  });
});

describe('other PBI-28 store methods', () => {
  it('reads the XP of a save, 0 without one', async () => {
    const { db, store } = fakeDb();
    expect(await store.saveXp('g1')).toBe(3000);
    db.save.findUnique.mockResolvedValueOnce(null);
    expect(await store.saveXp('none')).toBe(0);
  });

  it('deletes an account, and the guests last seen before the cutoff', async () => {
    const { db, store } = fakeDb();
    await store.deleteAccount('g1');
    expect(db.user.deleteMany).toHaveBeenCalledWith({ where: { id: 'g1' } });
    expect(await store.deleteStaleGuests(NOW)).toBe(2);
    expect(db.user.deleteMany).toHaveBeenLastCalledWith({
      where: { guest: true, lastSeenAt: { lt: NOW } },
    });
  });
});
