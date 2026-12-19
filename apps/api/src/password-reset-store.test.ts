import { expect, it, vi } from 'vitest';
import type { Db } from './db.js';
import { createPrismaStore } from './prisma-store.js';
function setup() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([{ id: 'u' }]),
    passwordReset: {
      upsert: vi.fn(),
      findUnique: vi.fn().mockResolvedValue({ userId: 'u' }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    user: { update: vi.fn() },
    deviceKey: { deleteMany: vi.fn(), create: vi.fn(), findMany: vi.fn().mockResolvedValue([]) },
  };
  const db = { $transaction: vi.fn((fn: (value: typeof tx) => unknown) => fn(tx)) };
  return { tx, store: createPrismaStore(db as unknown as Db) };
}
it('issues only for password accounts, under the same user lock used by consumption', async () => {
  const { tx, store } = setup();
  const expiresAt = new Date();
  expect(await store.issuePasswordReset('a@example.com', 'digest', expiresAt)).toBe(true);
  expect(tx.passwordReset.upsert).toHaveBeenCalledWith({
    where: { userId: 'u' },
    create: { userId: 'u', tokenHash: 'digest', expiresAt },
    update: { tokenHash: 'digest', expiresAt },
  });
  tx.$queryRaw.mockResolvedValue([]);
  expect(await store.issuePasswordReset('missing@example.com', 'other', expiresAt)).toBe(false);
  expect(tx.passwordReset.upsert).toHaveBeenCalledTimes(1);
});
it('rechecks token and expiry after locking and revokes devices only after consumption', async () => {
  const { tx, store } = setup();
  const now = new Date();
  expect(await store.consumePasswordReset('digest', 'password-hash', now)).toBe(true);
  expect(tx.passwordReset.deleteMany).toHaveBeenCalledWith({
    where: { userId: 'u', tokenHash: 'digest', expiresAt: { gt: now } },
  });
  expect(tx.user.update).toHaveBeenCalledWith({
    where: { id: 'u' },
    data: { passwordHash: 'password-hash', activeSessionId: null },
  });
  expect(tx.deviceKey.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u' } });
  tx.user.update.mockClear();
  tx.deviceKey.deleteMany.mockClear();
  tx.passwordReset.deleteMany.mockResolvedValue({ count: 0 });
  expect(await store.consumePasswordReset('digest', 'password-hash', now)).toBe(false);
  expect(tx.user.update).not.toHaveBeenCalled();
  expect(tx.deviceKey.deleteMany).not.toHaveBeenCalled();
  tx.passwordReset.findUnique.mockResolvedValue(null as never);
  expect(await store.consumePasswordReset('unknown', 'password-hash', now)).toBe(false);
});

it('locks the current password before admitting a device and rejects stale credentials', async () => {
  const { tx, store } = setup();
  tx.$queryRaw.mockResolvedValue([{ password_hash: 'new-hash' }] as never);
  expect(await store.addPasswordDeviceKey('u', 'stale-key', 'old-hash')).toBe(false);
  expect(tx.deviceKey.create).not.toHaveBeenCalled();
  expect(await store.addPasswordDeviceKey('u', 'current-key', 'new-hash')).toBe(true);
  expect(tx.deviceKey.create).toHaveBeenCalledWith({ data: { hash: 'current-key', userId: 'u' } });
  tx.$queryRaw.mockResolvedValue([]);
  expect(await store.addPasswordDeviceKey('missing', 'key', 'hash')).toBe(false);
});
