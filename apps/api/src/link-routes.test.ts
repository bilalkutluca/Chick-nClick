// "Save account" (POST /api/auth/link, PBI-28) against the memory store, with a fake Google check: the token
// "google:<id>" is valid for the Google account <id>.
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createMemoryStore } from './memory-store.js';

const app = () =>
  createApp({
    pingDatabase: () => Promise.resolve(),
    limits: { guest: 100, perMinute: 100, login: 100 },
    verifyGoogleToken: (token) =>
      Promise.resolve(token.startsWith('google:') ? token.slice(7) : null),
  });
type Server = ReturnType<typeof app>;
const cookieOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('device_key='))
    ?.split(';')[0];

/** A guest with a save of the given XP; returns its cookie and id */
async function guestWith(server: Server, xp = 0) {
  const created = await request(server).post('/api/auth/guest');
  const cookie = cookieOf(created)!;
  const session = await request(server).post('/api/session').set('Cookie', cookie);
  if (xp > 0) {
    await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({
        sessionId: session.body.sessionId,
        baseVersion: session.body.version,
        save: { ...newSave(), xp },
      });
  }
  return { cookie, id: created.body.user.id as string };
}
const link = (server: Server, cookie: string, body: object) =>
  request(server).post('/api/auth/link').set('Cookie', cookie).send(body);
const PASSWORD = {
  method: 'password',
  email: 'hen@example.com',
  username: 'Hen_1',
  password: 'correct horse',
};

describe('saving a guest account (PBI-28, §6.1-2)', () => {
  it('links email and password to the same user ID; the game stays and the device stays logged in', async () => {
    const server = app();
    const guest = await guestWith(server, 1500);
    const res = await link(server, guest.cookie, PASSWORD);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ user: { id: guest.id, username: 'Hen_1', guest: false } });
    // The same device key still works, and the save is the guest's (no data copied)
    const session = await request(server).post('/api/session').set('Cookie', guest.cookie);
    expect(session.body.save.xp).toBe(1500);
    const login = await request(server)
      .post('/api/auth/login')
      .send({ login: 'HEN@example.com', password: 'correct horse' });
    expect(login.body.user.id).toBe(guest.id);
  });

  it('links a Google account to the same user ID', async () => {
    const server = app();
    const guest = await guestWith(server);
    const res = await link(server, guest.cookie, {
      method: 'google',
      idToken: 'google:111',
      username: 'Hen_2',
    });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: guest.id, username: 'Hen_2', guest: false });
    const google = await request(server).post('/api/auth/google').send({ idToken: 'google:111' });
    expect(google.body.user.id).toBe(guest.id);
  });

  it('is only for guests, and answers 401 without a device key', async () => {
    const server = app();
    const guest = await guestWith(server);
    await link(server, guest.cookie, PASSWORD);
    const again = await link(server, guest.cookie, {
      ...PASSWORD,
      email: 'other@example.com',
      username: 'Hen_3',
    });
    expect(again.status).toBe(400);
    expect((await request(server).post('/api/auth/link').send(PASSWORD)).status).toBe(401);
  });

  it('answers 409 USERNAME_TAKEN for a name another account has, ignoring case', async () => {
    const server = app();
    await request(server)
      .post('/api/auth/register')
      .send({ email: 'a@example.com', username: 'Taken_1', password: 'correct horse' });
    const guest = await guestWith(server);
    const res = await link(server, guest.cookie, { ...PASSWORD, username: 'taken_1' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('USERNAME_TAKEN');
  });

  it.each([
    ['a short username', { username: 'ab' }],
    ['a profane username', { username: 'xShitx' }],
    ['a short password', { password: 'short' }],
    ['a password over 72 bytes', { password: 'ş'.repeat(40) }],
    ['no method', { method: undefined }],
  ])('answers 400 INVALID_REQUEST for %s', async (_name, change) => {
    const server = app();
    const guest = await guestWith(server);
    const res = await link(server, guest.cookie, { ...PASSWORD, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });
});

describe('an email or Google account that already has a game (§6.1-3)', () => {
  /** A password account with a save at level 3 (3,000 XP), and a guest at level 2 (1,500 XP) */
  async function conflict(server: Server) {
    const existing = await request(server)
      .post('/api/auth/register')
      .send({ email: 'hen@example.com', username: 'Old_1', password: 'correct horse' });
    const existingCookie = cookieOf(existing)!;
    const session = await request(server).post('/api/session').set('Cookie', existingCookie);
    await request(server)
      .put('/api/save')
      .set('Cookie', existingCookie)
      .send({
        sessionId: session.body.sessionId,
        baseVersion: session.body.version,
        save: { ...newSave(), xp: 3000 },
      });
    const guest = await guestWith(server, 1500);
    return { existingId: existing.body.user.id as string, existingCookie, guest };
  }

  it('shows both levels side by side and changes nothing', async () => {
    const server = app();
    const { guest } = await conflict(server);
    const res = await link(server, guest.cookie, PASSWORD);
    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: {
        code: 'LINK_CONFLICT',
        message: expect.any(String),
        guestLevel: 2,
        existingLevel: 3,
      },
    });
    const session = await request(server).post('/api/session').set('Cookie', guest.cookie);
    expect(session.body.save.xp).toBe(1500);
  });

  it('keeps the existing game: this device logs in to it and the guest is deleted', async () => {
    const server = app();
    const { existingId, guest } = await conflict(server);
    const res = await link(server, guest.cookie, { ...PASSWORD, keep: 'existing' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: existingId, username: 'Old_1', guest: false });
    const session = await request(server).post('/api/session').set('Cookie', cookieOf(res)!);
    expect(session.body.save.xp).toBe(3000);
    expect((await request(server).post('/api/session').set('Cookie', guest.cookie)).status).toBe(
      401,
    );
  });

  it("keeps the guest's game: the other account is deleted and the guest gets the credentials", async () => {
    const server = app();
    const { existingCookie, guest } = await conflict(server);
    const res = await link(server, guest.cookie, { ...PASSWORD, username: 'Old_1', keep: 'guest' });
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: guest.id, username: 'Old_1', guest: false });
    expect((await request(server).post('/api/session').set('Cookie', existingCookie)).status).toBe(
      401,
    );
    const login = await request(server)
      .post('/api/auth/login')
      .send({ login: 'hen@example.com', password: 'correct horse' });
    expect(login.body.user.id).toBe(guest.id);
  });

  it('needs the password of the existing account: a wrong one answers 401 and deletes nothing', async () => {
    const server = app();
    const { existingCookie, guest } = await conflict(server);
    const res = await link(server, guest.cookie, {
      ...PASSWORD,
      password: 'wrong horse',
      keep: 'guest',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect((await request(server).post('/api/session').set('Cookie', existingCookie)).status).toBe(
      200,
    );
  });

  it('applies the per-account lock of /auth/login: after 10 wrong passwords even the right one gets 429', async () => {
    const server = app();
    const { existingCookie, guest } = await conflict(server);
    for (let i = 0; i < 10; i++) {
      const wrong = await link(server, guest.cookie, {
        ...PASSWORD,
        password: `wrong horse ${i}`,
        keep: 'guest',
      });
      expect(wrong.status).toBe(401);
    }
    const blocked = await link(server, guest.cookie, { ...PASSWORD, keep: 'guest' });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // The same lock covers the normal login of that email, and the account is untouched
    const login = await request(server)
      .post('/api/auth/login')
      .send({ login: 'hen@example.com', password: 'correct horse' });
    expect(login.status).toBe(429);
    expect((await request(server).post('/api/session').set('Cookie', existingCookie)).status).toBe(
      200,
    );
  });

  it('answers 401 when the proof went stale before the write (a password reset in between)', async () => {
    const memory = createMemoryStore();
    const stale = createApp({
      pingDatabase: () => Promise.resolve(),
      limits: { guest: 100, perMinute: 100, login: 100 },
      store: {
        ...memory,
        linkGuest: () => Promise.resolve('CREDENTIALS_CHANGED' as const),
        joinExisting: () => Promise.resolve('CREDENTIALS_CHANGED' as const),
      },
    });
    const { guest } = await conflict(stale);
    for (const keep of ['guest', 'existing']) {
      const res = await link(stale, guest.cookie, { ...PASSWORD, keep });
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
  });

  it('works the same for a Google account that already has a game', async () => {
    const server = app();
    await request(server)
      .post('/api/auth/google')
      .send({ idToken: 'google:222', username: 'Gold_1' });
    const guest = await guestWith(server);
    const body = { method: 'google', idToken: 'google:222', username: 'Hen_4' };
    expect((await link(server, guest.cookie, body)).body.error.code).toBe('LINK_CONFLICT');
    const kept = await link(server, guest.cookie, { ...body, keep: 'existing' });
    expect(kept.body.user.username).toBe('Gold_1');
    const forged = await link(server, (await guestWith(server)).cookie, {
      ...body,
      idToken: 'forged',
    });
    expect(forged.status).toBe(401);
  });
});
