// PBI-28 against a real PostgreSQL with the migrations applied: saving a guest account (POST /api/auth/link), the
// link conflict and its two choices, and the 90-day guest cleanup (docs/api.md; GDD §6.1-2, -3, -6). Google is
// replaced by a fake token check: "google:<id>" is a valid token of the Google account <id>.
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DEVICE_COOKIE, hashDeviceKey } from './accounts.js';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { runGuestCleanup } from './guest-cleanup.js';
import { createPrismaStore } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const store = createPrismaStore(db);
const created: string[] = [];
/** Every email of this file starts with l_ and every Google ID with it-link-, so leftovers can be removed */
const OWN = {
  OR: [
    { email: { startsWith: 'l_', endsWith: '@example.com' } },
    { googleId: { startsWith: 'it-link-' } },
  ],
};

beforeAll(async () => {
  await db.user.deleteMany({ where: OWN });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { OR: [{ id: { in: created } }, ...OWN.OR] } });
  await db.$disconnect();
});

const server = createApp({
  pingDatabase: () => Promise.resolve(),
  store,
  limits: { guest: 1_000, perMinute: 1_000, login: 1_000 },
  verifyGoogleToken: (token) =>
    Promise.resolve(token.startsWith('google:') ? token.slice(7) : null),
});

const unique = () => randomUUID().replaceAll('-', '').slice(0, 10);
const cookieOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith(`${DEVICE_COOKIE}=`))
    ?.split(';')[0];

/** A guest whose save has `xp`; returns its cookie and id */
async function guestWith(xp = 0) {
  const res = await request(server).post('/api/auth/guest');
  created.push(res.body.user.id);
  const cookie = cookieOf(res)!;
  const session = await request(server).post('/api/session').set('Cookie', cookie);
  if (xp > 0) {
    const saved = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({
        sessionId: session.body.sessionId,
        baseVersion: session.body.version,
        save: { ...newSave(), xp },
      });
    expect(saved.status).toBe(200);
  }
  return { cookie, id: res.body.user.id as string };
}

/** A password account whose save has `xp` */
async function passwordAccountWith(xp: number) {
  const login = {
    email: `l_${unique()}@example.com`,
    username: `L_${unique()}`,
    password: 'correct horse',
  };
  const res = await request(server).post('/api/auth/register').send(login);
  created.push(res.body.user.id);
  const cookie = cookieOf(res)!;
  const session = await request(server).post('/api/session').set('Cookie', cookie);
  await request(server)
    .put('/api/save')
    .set('Cookie', cookie)
    .send({
      sessionId: session.body.sessionId,
      baseVersion: session.body.version,
      save: { ...newSave(), xp },
    });
  return { ...login, id: res.body.user.id as string, cookie };
}

const link = (cookie: string, body: object) =>
  request(server).post('/api/auth/link').set('Cookie', cookie).send(body);

describe('AC 1: "Save account" links to the same user ID; no data is copied', () => {
  it('turns the guest row into a password account and leaves its save and device key as they were', async () => {
    const guest = await guestWith(1500);
    const before = await db.save.findUniqueOrThrow({ where: { userId: guest.id } });
    const email = `l_${unique()}@Example.com`;
    const username = `L_${unique()}`;
    const res = await link(guest.cookie, {
      method: 'password',
      email,
      username,
      password: 'correct horse',
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: guest.id, username, guest: false });
    const user = await db.user.findUniqueOrThrow({
      where: { id: guest.id },
      include: { save: true, deviceKeys: true },
    });
    expect(user).toMatchObject({
      guest: false,
      email: email.toLowerCase(),
      username,
      usernameKey: username.toLowerCase(),
    });
    expect(await bcrypt.compare('correct horse', user.passwordHash!)).toBe(true);
    expect(user.save).toEqual(before);
    expect(user.deviceKeys.map((k) => k.hash)).toEqual([
      hashDeviceKey(guest.cookie.slice(DEVICE_COOKIE.length + 1)),
    ]);
  });

  it('links a Google account: only its ID is stored', async () => {
    const guest = await guestWith();
    const googleId = `it-link-${unique()}`;
    const res = await link(guest.cookie, {
      method: 'google',
      idToken: `google:${googleId}`,
      username: `L_${unique()}`,
    });
    expect(res.status).toBe(200);
    const user = await db.user.findUniqueOrThrow({ where: { id: guest.id } });
    expect(user).toMatchObject({ guest: false, googleId, email: null, passwordHash: null });
  });

  it('lets only one of two parallel store links of the same guest through (the row lock)', async () => {
    const guest = await guestWith();
    const credentials = () => ({
      kind: 'password' as const,
      email: `l_${unique()}@example.com`,
      passwordHash: 'hash',
      username: `L_${unique()}`,
      usernameKey: `l_${unique()}`,
    });
    const results = await Promise.all([
      store.linkGuest(guest.id, credentials(), null, new Date()),
      store.linkGuest(guest.id, credentials(), null, new Date()),
    ]);
    expect(results.filter((r) => r === 'NOT_GUEST')).toHaveLength(1);
    expect(results.filter((r) => typeof r === 'object')).toHaveLength(1);
  });

  it('answers 409 USERNAME_TAKEN for a name in another case and 409 EMAIL_TAKEN for a taken email', async () => {
    const other = await passwordAccountWith(10);
    const googleOnly = await request(server)
      .post('/api/auth/google')
      .send({ idToken: `google:it-link-${unique()}`, username: `L_${unique()}` });
    created.push(googleOnly.body.user.id);
    const guest = await guestWith();
    const name = await link(guest.cookie, {
      method: 'password',
      email: `l_${unique()}@example.com`,
      username: other.username.toUpperCase(),
      password: 'correct horse',
    });
    expect(name.status).toBe(409);
    expect(name.body.error.code).toBe('USERNAME_TAKEN');
    // An email held by a row without a password (not a login, so no conflict) is still unique in the database
    const email = `l_${unique()}@example.com`;
    await db.user.update({ where: { id: googleOnly.body.user.id }, data: { email } });
    const taken = await link(guest.cookie, {
      method: 'password',
      email,
      username: `L_${unique()}`,
      password: 'correct horse',
    });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe('EMAIL_TAKEN');
    expect(await db.user.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      guest: true,
    });
  });

  it('answers 401 without a device key or for a bad Google token, and 400 for a bad body', async () => {
    const body = {
      method: 'password',
      email: `l_${unique()}@example.com`,
      username: `L_${unique()}`,
      password: 'correct horse',
    };
    const noKey = await request(server).post('/api/auth/link').send(body);
    expect(noKey.status).toBe(401);
    expect(noKey.body.error.code).toBe('UNAUTHENTICATED');
    const guest = await guestWith();
    const google = await link(guest.cookie, {
      method: 'google',
      idToken: 'forged',
      username: `L_${unique()}`,
    });
    expect(google.status).toBe(401);
    expect(google.body.error.code).toBe('INVALID_CREDENTIALS');
    const bad = await link(guest.cookie, { ...body, username: 'ab' });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_REQUEST');
  });

  it('accepts only one of two links of the same guest sent at the same moment', async () => {
    const guest = await guestWith();
    const results = await Promise.all([
      link(guest.cookie, {
        method: 'password',
        email: `l_${unique()}@example.com`,
        username: `L_${unique()}`,
        password: 'correct horse',
      }),
      link(guest.cookie, {
        method: 'password',
        email: `l_${unique()}@example.com`,
        username: `L_${unique()}`,
        password: 'correct horse',
      }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
    const user = await db.user.findUniqueOrThrow({ where: { id: guest.id } });
    const winner = results.find((r) => r.status === 200)!;
    expect(user.username).toBe(winner.body.user.username);
  });
});

describe('AC 2: an email or Google account that already has a game', () => {
  it('answers LINK_CONFLICT with both levels and changes nothing in the database', async () => {
    const existing = await passwordAccountWith(3000);
    const guest = await guestWith(1500);
    const res = await link(guest.cookie, {
      method: 'password',
      email: existing.email,
      username: `L_${unique()}`,
      password: existing.password,
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'LINK_CONFLICT',
      guestLevel: 2,
      existingLevel: 3,
    });
    expect(await db.user.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      guest: true,
    });
    expect(await db.user.findUnique({ where: { id: existing.id } })).not.toBeNull();
  });

  it('keep "existing": the device gets a key of the existing account and the guest row and save are deleted', async () => {
    const existing = await passwordAccountWith(3000);
    const guest = await guestWith(1500);
    const res = await link(guest.cookie, {
      method: 'password',
      email: existing.email,
      username: `L_${unique()}`,
      password: existing.password,
      keep: 'existing',
    });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(existing.id);
    expect(await db.user.findUnique({ where: { id: guest.id } })).toBeNull();
    expect(await db.save.findUnique({ where: { userId: guest.id } })).toBeNull();
    const key = hashDeviceKey(cookieOf(res)!.slice(DEVICE_COOKIE.length + 1));
    expect(await db.deviceKey.findUnique({ where: { hash: key } })).toMatchObject({
      userId: existing.id,
    });
  });

  it('keep "guest": the existing account, its save and keys are deleted and the guest takes the email', async () => {
    const existing = await passwordAccountWith(3000);
    const guest = await guestWith(1500);
    const res = await link(guest.cookie, {
      method: 'password',
      email: existing.email,
      username: existing.username,
      password: existing.password,
      keep: 'guest',
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: guest.id, username: existing.username, guest: false });
    expect(await db.user.findUnique({ where: { id: existing.id } })).toBeNull();
    expect(await db.save.findUnique({ where: { userId: existing.id } })).toBeNull();
    expect(await db.deviceKey.count({ where: { userId: existing.id } })).toBe(0);
    const user = await db.user.findUniqueOrThrow({
      where: { id: guest.id },
      include: { save: true },
    });
    expect(user.email).toBe(existing.email.toLowerCase());
    expect(user.save!.xp).toBe(1500);
  });

  it('a wrong password of the existing account answers 401 and deletes nothing', async () => {
    const existing = await passwordAccountWith(3000);
    const guest = await guestWith(1500);
    const res = await link(guest.cookie, {
      method: 'password',
      email: existing.email,
      username: `L_${unique()}`,
      password: 'wrong horse',
      keep: 'guest',
    });
    expect(res.status).toBe(401);
    expect(await db.user.findUnique({ where: { id: existing.id } })).not.toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      guest: true,
    });
  });

  it('refuses a proof that went stale: a password changed after the check deletes nothing', async () => {
    const existing = await passwordAccountWith(3000);
    const guest = await guestWith(1500);
    const proved = (await db.user.findUniqueOrThrow({ where: { id: existing.id } })).passwordHash!;
    await db.user.update({
      where: { id: existing.id },
      data: { passwordHash: await bcrypt.hash('reset horse', 4) },
    });
    const result = await store.linkGuest(
      guest.id,
      {
        kind: 'password',
        email: existing.email.toLowerCase(),
        passwordHash: proved,
        username: `L_${unique()}`,
        usernameKey: `l_${unique()}`,
      },
      { userId: existing.id, passwordHash: proved },
      new Date(),
    );
    expect(result).toBe('CREDENTIALS_CHANGED');
    expect(
      await store.joinExisting(
        guest.id,
        { userId: existing.id, passwordHash: proved },
        `k-${unique()}`,
      ),
    ).toBe('CREDENTIALS_CHANGED');
    expect(await db.user.findUnique({ where: { id: existing.id } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: guest.id } })).not.toBeNull();
  });

  it('keep "guest" with a Google account that already has a game: the Google token is the proof', async () => {
    const googleId = `it-link-${unique()}`;
    const first = await request(server)
      .post('/api/auth/google')
      .send({ idToken: `google:${googleId}`, username: `L_${unique()}` });
    created.push(first.body.user.id);
    const guest = await guestWith(1500);
    const res = await link(guest.cookie, {
      method: 'google',
      idToken: `google:${googleId}`,
      username: `L_${unique()}`,
      keep: 'guest',
    });
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(guest.id);
    expect(await db.user.findUnique({ where: { id: first.body.user.id } })).toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { id: guest.id } })).toMatchObject({
      googleId,
      guest: false,
    });
  });

  it('keep "existing" with a Google account that already has a game', async () => {
    const googleId = `it-link-${unique()}`;
    const first = await request(server)
      .post('/api/auth/google')
      .send({ idToken: `google:${googleId}`, username: `L_${unique()}` });
    created.push(first.body.user.id);
    const guest = await guestWith();
    const body = { method: 'google', idToken: `google:${googleId}`, username: `L_${unique()}` };
    expect((await link(guest.cookie, body)).status).toBe(409);
    const kept = await link(guest.cookie, { ...body, keep: 'existing' });
    expect(kept.body.user.id).toBe(first.body.user.id);
    expect(await db.user.findUnique({ where: { id: guest.id } })).toBeNull();
  });
});

describe('AC 3: guests unseen for 90 days are deleted', () => {
  const DAY = 24 * 60 * 60 * 1000;

  it('deletes old guests with their save and keys, keeps recent guests and old permanent accounts', async () => {
    const now = new Date();
    const old = await guestWith();
    const recent = await guestWith();
    const permanent = await passwordAccountWith(10);
    await db.user.updateMany({
      where: { id: { in: [old.id, permanent.id] } },
      data: { lastSeenAt: new Date(now.getTime() - 91 * DAY) },
    });
    await db.user.update({
      where: { id: recent.id },
      data: { lastSeenAt: new Date(now.getTime() - 89 * DAY) },
    });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    // The cleanup sees the whole shared database; only this file's rows are asserted
    await runGuestCleanup(store, now);
    expect(await db.user.findUnique({ where: { id: old.id } })).toBeNull();
    expect(await db.save.findUnique({ where: { userId: old.id } })).toBeNull();
    expect(await db.deviceKey.count({ where: { userId: old.id } })).toBe(0);
    expect(await db.user.findUnique({ where: { id: recent.id } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: permanent.id } })).not.toBeNull();
  });

  it('keeps a guest seen exactly 90 days ago and deletes one seen 1 ms earlier', async () => {
    const now = new Date();
    const atLimit = await guestWith();
    const past = await guestWith();
    const limit = now.getTime() - 90 * DAY;
    await db.user.update({ where: { id: atLimit.id }, data: { lastSeenAt: new Date(limit) } });
    await db.user.update({ where: { id: past.id }, data: { lastSeenAt: new Date(limit - 1) } });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await runGuestCleanup(store, now);
    expect(await db.user.findUnique({ where: { id: atLimit.id } })).not.toBeNull();
    expect(await db.user.findUnique({ where: { id: past.id } })).toBeNull();
  });

  it('counts opening the game and saving as seen', async () => {
    const guest = await guestWith();
    const longAgo = new Date(Date.now() - 100 * DAY);
    await db.user.update({ where: { id: guest.id }, data: { lastSeenAt: longAgo } });
    const session = await request(server).post('/api/session').set('Cookie', guest.cookie);
    const afterSession = await db.user.findUniqueOrThrow({ where: { id: guest.id } });
    expect(afterSession.lastSeenAt.getTime()).toBeGreaterThan(longAgo.getTime());
    await db.user.update({ where: { id: guest.id }, data: { lastSeenAt: longAgo } });
    await request(server).put('/api/save').set('Cookie', guest.cookie).send({
      sessionId: session.body.sessionId,
      baseVersion: session.body.version,
      save: newSave(),
    });
    const afterSave = await db.user.findUniqueOrThrow({ where: { id: guest.id } });
    expect(afterSave.lastSeenAt.getTime()).toBeGreaterThan(longAgo.getTime());
  });
});
