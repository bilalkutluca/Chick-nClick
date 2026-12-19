// PBI-23 against a real PostgreSQL with the migrations applied (`npm run db:deploy -w @chicken-farm/api`): every
// acceptance criterion and every error answer of the guest and session routes (docs/api.md, GDD §6.1, §6.2).
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { newSave, type SaveGame } from '@chicken-farm/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { DEVICE_COOKIE, hashDeviceKey } from './accounts.js';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const server = createApp({
  pingDatabase: () => Promise.resolve(),
  store: createPrismaStore(db),
  limits: { guest: 1_000, perMinute: 1_000 },
});

interface Device {
  userId: string;
  cookie: string;
  key: string;
}

/** POST /api/auth/guest, as the first visit of a device */
async function newGuest(): Promise<Device> {
  const res = await request(server).post('/api/auth/guest');
  expect(res.status).toBe(201);
  const cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith(`${DEVICE_COOKIE}=`))!
    .split(';')[0]!;
  created.push(res.body.user.id);
  return { userId: res.body.user.id, cookie, key: cookie.slice(DEVICE_COOKIE.length + 1) };
}

const openGame = (device: Device) =>
  request(server).post('/api/session').set('Cookie', device.cookie);
const putSave = (
  device: Device,
  sessionId: string,
  baseVersion: number,
  save: SaveGame = newSave(),
) =>
  request(server)
    .put('/api/save')
    .set('Cookie', device.cookie)
    .send({ sessionId, baseVersion, save });

describe('AC 1: the first visit creates a real account and a key on the device (§6.1-1)', () => {
  it('stores a guest account with its save at version 0 and only the hash of the key', async () => {
    const device = await newGuest();
    const user = await db.user.findUniqueOrThrow({
      where: { id: device.userId },
      include: { save: true, deviceKeys: true },
    });
    expect(user.guest).toBe(true);
    expect(user.deviceKeys.map((k) => k.hash)).toEqual([hashDeviceKey(device.key)]);
    expect(user.deviceKeys[0]!.hash).not.toContain(device.key);
    expect(user.save).toMatchObject({ version: 0, data: newSave(), xp: 0 });
  });

  it('gives every device its own account and key', async () => {
    const a = await newGuest();
    const b = await newGuest();
    expect(a.userId).not.toBe(b.userId);
    expect(a.key).not.toBe(b.key);
  });

  it('loads the account by its cookie: the first session returns the new save', async () => {
    const device = await newGuest();
    const res = await openGame(device);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ version: 1, save: newSave(), offline: null, flagged: false });
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    // The cookie is set again, so it lasts 400 days from the last time the game was opened
    expect(String(res.headers['set-cookie'])).toContain(`${DEVICE_COOKIE}=${device.key}`);
  });
});

describe('AC 2: opening the game replaces the session; the old device is rejected (§6.2-1)', () => {
  it('rejects the next save of the old session with 409 SESSION_REPLACED', async () => {
    const device = await newGuest();
    const a = await openGame(device);
    const b = await openGame(device);
    expect(b.body.sessionId).not.toBe(a.body.sessionId);

    const fromA = await putSave(device, a.body.sessionId, b.body.version);
    expect(fromA.status).toBe(409);
    expect(fromA.body).toEqual({
      error: { code: 'SESSION_REPLACED', message: expect.any(String) },
    });
    const fromB = await putSave(device, b.body.sessionId, b.body.version);
    expect(fromB.status).toBe(200);
  });

  it('checks the session before the version: an old session with an old version is SESSION_REPLACED', async () => {
    const device = await newGuest();
    const a = await openGame(device);
    await openGame(device);
    const res = await putSave(device, a.body.sessionId, a.body.version);
    expect(res.body.error.code).toBe('SESSION_REPLACED');
  });

  it('"Continue here" takes the session back and loads the latest cloud save', async () => {
    const device = await newGuest();
    const a = await openGame(device);
    const b = await openGame(device);
    await putSave(device, b.body.sessionId, b.body.version, { ...newSave(), eggs: 777 });
    const again = await openGame(device);
    expect(again.body.save.eggs).toBe(777);
    expect(again.body.sessionId).not.toBe(a.body.sessionId);
    expect((await putSave(device, again.body.sessionId, again.body.version)).status).toBe(200);
    const fromB = await putSave(device, b.body.sessionId, again.body.version + 1);
    expect(fromB.status).toBe(409);
    expect(fromB.body.error.code).toBe('SESSION_REPLACED');
  });

  it('answers SESSION_REPLACED for a save before any session was opened, or with a made-up session', async () => {
    const device = await newGuest();
    const before = await putSave(device, randomUUID(), 0);
    expect(before.status).toBe(409);
    expect(before.body.error.code).toBe('SESSION_REPLACED');
    const session = await openGame(device);
    const madeUp = await putSave(device, randomUUID(), session.body.version);
    expect(madeUp.body.error.code).toBe('SESSION_REPLACED');
  });

  it('answers STALE_VERSION, not a database error, for a base version above the 32-bit column', async () => {
    const device = await newGuest();
    const session = await openGame(device);
    const res = await putSave(device, session.body.sessionId, 2 ** 31);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STALE_VERSION');
  });

  it('stores an accepted save with version + 1, the server time and the xp column', async () => {
    const device = await newGuest();
    const session = await openGame(device);
    const save = { ...newSave(), xp: 1.23e36, eggs: 1e30 };
    const before = Date.now();
    const res = await putSave(device, session.body.sessionId, session.body.version, save);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      version: session.body.version + 1,
      savedAt: expect.any(Number),
      flagged: false,
    });
    expect(res.body.savedAt).toBeGreaterThanOrEqual(before - 1000);
    const row = await db.save.findUniqueOrThrow({ where: { userId: device.userId } });
    expect(row).toMatchObject({ version: res.body.version, xp: 1.23e36, data: save });
    expect(row.savedAt.getTime()).toBe(res.body.savedAt);
  });

  it('answers 409 STALE_VERSION for a base version that is not the stored one', async () => {
    const device = await newGuest();
    const session = await openGame(device);
    for (const baseVersion of [session.body.version - 1, session.body.version + 1]) {
      const res = await putSave(device, session.body.sessionId, baseVersion);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('STALE_VERSION');
    }
    const row = await db.save.findUniqueOrThrow({ where: { userId: device.userId } });
    expect(row.version).toBe(session.body.version);
  });

  it('accepts only one of two saves on the same base version sent at once', async () => {
    const device = await newGuest();
    const session = await openGame(device);
    const results = await Promise.all([
      putSave(device, session.body.sessionId, session.body.version, { ...newSave(), eggs: 1 }),
      putSave(device, session.body.sessionId, session.body.version, { ...newSave(), eggs: 2 }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('STALE_VERSION');
    const row = await db.save.findUniqueOrThrow({ where: { userId: device.userId } });
    expect(row.version).toBe(session.body.version + 1);
  });

  it('waits for a session change in progress and then rejects the save of the replaced session', async () => {
    const device = await newGuest();
    const a = await openGame(device);
    let pending: Promise<request.Response> | undefined;
    let settled = false;
    // Another device's POST /api/session, held open: it has locked the user row and changed the session
    await db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${device.userId}::uuid FOR UPDATE`;
        await tx.user.update({
          where: { id: device.userId },
          data: { activeSessionId: randomUUID() },
        });
        pending = putSave(device, a.body.sessionId, a.body.version, { ...newSave(), eggs: 5 }).then(
          (res) => {
            settled = true;
            return res;
          },
        );
        await new Promise((resolve) => setTimeout(resolve, 500));
        // Without FOR UPDATE the save would read the old session and be written here
        expect(settled).toBe(false);
      },
      { timeout: 10_000 },
    );
    const res = await pending!;
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SESSION_REPLACED');
    const row = await db.save.findUniqueOrThrow({ where: { userId: device.userId } });
    expect(row.version).toBe(a.body.version);
  });
});

describe('AC 3: guests stay out of the friend routes (§6.1-5)', () => {
  it.each([
    ['post', '/api/friends/requests'],
    ['get', '/api/friends'],
    ['get', '/api/players/someone'],
    ['get', '/api/leaderboard/friends'],
  ] as const)('%s %s answers 403 GUEST_NOT_ALLOWED to a guest', async (method, path) => {
    const device = await newGuest();
    const res = await request(server)[method](path).set('Cookie', device.cookie);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('GUEST_NOT_ALLOWED');
  });

  it('lets a permanent account past the guard', async () => {
    const device = await newGuest();
    await db.user.update({ where: { id: device.userId }, data: { guest: false } });
    const res = await request(server).get('/api/friends').set('Cookie', device.cookie);
    // Past the guard: neither 401 nor 403. What answers then (404 for now) comes with the friend routes (PBI-32)
    expect([401, 403]).not.toContain(res.status);
  });
});

describe('errors of the contract (docs/api.md)', () => {
  it.each([
    ['without a cookie', undefined],
    ['with an unknown key', `${DEVICE_COOKIE}=not-a-key-of-any-account`],
  ])('answers 401 UNAUTHENTICATED %s', async (_name, cookie) => {
    for (const call of [
      request(server).post('/api/session'),
      request(server).put('/api/save').send({}),
      request(server).get('/api/friends'),
      request(server).get('/api/players/someone'),
      request(server).get('/api/leaderboard/friends'),
    ]) {
      const res = await (cookie ? call.set('Cookie', cookie) : call);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });

  it.each([
    ['no body', {}],
    ['no session', { baseVersion: 1, save: newSave() }],
    ['a negative version', { sessionId: 'x', baseVersion: -1, save: newSave() }],
    ['a broken save', { sessionId: 'x', baseVersion: 1, save: { ...newSave(), eggs: -5 } }],
  ])('answers 400 INVALID_REQUEST for %s, before the session is checked', async (_name, body) => {
    const device = await newGuest();
    const res = await request(server).put('/api/save').set('Cookie', device.cookie).send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });
});
