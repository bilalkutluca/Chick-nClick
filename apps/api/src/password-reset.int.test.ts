import request from 'supertest';
import { vi } from 'vitest';
import { createApp } from './app.js';
import { passwordResetContract } from './test/password-reset-contract.js';
import { randomUUID } from 'node:crypto';
import { afterAll, expect, it } from 'vitest';
import { newSave, PASSWORD_RESET } from '@chicken-farm/shared';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';
import { hashDeviceKey } from './accounts.js';
const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const store = createPrismaStore(db);
const ids: string[] = [];
afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: ids } } });
  await db.$disconnect();
});
it('atomically consumes once, replaces tokens, expires, revokes devices and preserves saves', async () => {
  const id = randomUUID(),
    email = id + '@example.com',
    now = new Date();
  const account = await store.createPasswordAccount(
    hashDeviceKey(id),
    { email, username: id, usernameKey: id, passwordHash: 'old-hash' },
    newSave(),
    now,
  );
  if (typeof account === 'string') throw Error(account);
  ids.push(account.id);
  const expiry = new Date(now.getTime() + PASSWORD_RESET.ttlMs);
  expect(await store.issuePasswordReset('missing@example.com', 'x', expiry)).toBe(false);
  await store.startSession(account.id, randomUUID(), now);
  await store.issuePasswordReset(email, hashDeviceKey('first'), expiry);
  await store.issuePasswordReset(email, hashDeviceKey('second'), expiry);
  expect(await store.consumePasswordReset(hashDeviceKey('first'), 'new-hash', now)).toBe(false);
  expect(await store.consumePasswordReset(hashDeviceKey('second'), 'new-hash', expiry)).toBe(false);
  const results = await Promise.all([
    store.consumePasswordReset(hashDeviceKey('second'), 'new-hash', now),
    store.consumePasswordReset(hashDeviceKey('second'), 'new-hash', now),
  ]);
  expect(results.sort()).toEqual([false, true]);
  const user = await db.user.findUniqueOrThrow({
    where: { id: account.id },
    include: { deviceKeys: true, passwordReset: true, save: true },
  });
  expect(user.passwordHash).toBe('new-hash');
  expect(user.activeSessionId).toBeNull();
  expect(user.deviceKeys).toHaveLength(0);
  expect(user.passwordReset).toBeNull();
  expect(user.save!.data).toEqual(newSave());
  // A login that read the old hash before reset cannot restore access afterwards.
  expect(
    await store.addPasswordDeviceKey(account.id, hashDeviceKey('stale-login'), 'old-hash'),
  ).toBe(false);
  expect(await store.findByDeviceKey(hashDeviceKey('stale-login'))).toBeNull();
  expect(
    await store.addPasswordDeviceKey(account.id, hashDeviceKey('fresh-login'), 'new-hash'),
  ).toBe(true);
  expect((await store.findByDeviceKey(hashDeviceKey('fresh-login')))?.id).toBe(account.id);
});

passwordResetContract(
  () => createPrismaStore(db),
  (id) => {
    ids.push(id);
  },
);

it('does not send recovery mail to existing email-bearing guest or Google-only users', async () => {
  const passwordlessIds: string[] = [];
  const pending: Promise<boolean>[] = [];
  const mailer = vi.fn().mockResolvedValue(undefined);
  const app = createApp({
    pingDatabase: async () => {},
    resetMailer: mailer,
    store: {
      ...store,
      issuePasswordReset(...args) {
        const work = store.issuePasswordReset(...args);
        pending.push(work);
        return work;
      },
    },
  });
  for (const guest of [true, false]) {
    const id = randomUUID();
    const account = await store.createGuest(hashDeviceKey(id), newSave(), new Date());
    ids.push(account.id);
    passwordlessIds.push(account.id);
    const email = id + '@example.com';
    await db.user.update({
      where: { id: account.id },
      data: { email, guest, googleId: guest ? null : id },
    });
    const response = await request(app).post('/api/auth/password-reset').send({ email });
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
  }
  await new Promise<void>((resolve) => setImmediate(resolve));
  await Promise.all(pending);
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(mailer).not.toHaveBeenCalled();
  expect(await db.passwordReset.count({ where: { userId: { in: passwordlessIds } } })).toBe(0);
});
