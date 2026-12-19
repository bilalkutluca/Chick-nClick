// POST /api/auth/google of PBI-26 against the memory store, with a fake token check: a token "google:<id>" is valid
// for the Google account <id>, anything else is not.
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { GoogleUnavailableError } from './google.js';
import { createMemoryStore } from './memory-store.js';

const app = () =>
  createApp({
    pingDatabase: () => Promise.resolve(),
    limits: { guest: 100, perMinute: 100, login: 100 },
    verifyGoogleToken: (token) =>
      Promise.resolve(token.startsWith('google:') ? token.slice(7) : null),
  });
const google = (server: ReturnType<typeof app>, body: object) =>
  request(server).post('/api/auth/google').send(body);
const cookieOf = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]?.split(';')[0];

describe('Google sign-in (PBI-26)', () => {
  it('asks for a username at the first sign-in, creates the account with it, then logs in', async () => {
    const server = app();
    const first = await google(server, { idToken: 'google:111' });
    expect(first.status).toBe(400);
    expect(first.body.error.code).toBe('USERNAME_REQUIRED');
    expect(cookieOf(first)).toBeUndefined();

    const created = await google(server, { idToken: 'google:111', username: 'Hen_1' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({
      user: { id: expect.any(String), username: 'Hen_1', guest: false },
    });
    expect(cookieOf(created)).toMatch(/^device_key=/);

    // Later sign-ins log in to the same account, with or without a username, even one against the rules
    for (const body of [
      { idToken: 'google:111' },
      { idToken: 'google:111', username: 'Other' },
      { idToken: 'google:111', username: 'ab' },
    ]) {
      const again = await google(server, body);
      expect(again.status).toBe(200);
      expect(again.body.user).toEqual({
        id: created.body.user.id,
        username: 'Hen_1',
        guest: false,
      });
      expect(cookieOf(again)).not.toBe(cookieOf(created));
    }
  });

  it('logs in on a new device without logging out the first', async () => {
    const server = app();
    const first = cookieOf(await google(server, { idToken: 'google:222', username: 'Hen_2' }))!;
    const second = cookieOf(await google(server, { idToken: 'google:222' }))!;
    for (const cookie of [first, second]) {
      expect((await request(server).post('/api/session').set('Cookie', cookie)).status).toBe(200);
    }
  });

  it('answers 401 INVALID_CREDENTIALS for a token that does not check out', async () => {
    const res = await google(app(), { idToken: 'forged', username: 'Hen_3' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('shares usernames with password accounts, ignoring case', async () => {
    const server = app();
    await request(server)
      .post('/api/auth/register')
      .send({ email: 'hen@example.com', username: 'Hen_4', password: 'correct horse' });
    const res = await google(server, { idToken: 'google:444', username: 'hen_4' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('USERNAME_TAKEN');
    const other = await request(server)
      .post('/api/auth/register')
      .send({ email: 'x@example.com', username: 'HEN_5', password: 'correct horse' });
    await google(server, { idToken: 'google:555', username: 'Hen_6' });
    const taken = await request(server)
      .post('/api/auth/register')
      .send({ email: 'y@example.com', username: 'hen_6', password: 'correct horse' });
    expect(other.status).toBe(201);
    expect(taken.status).toBe(409);
  });

  it.each([
    ['no token', {}],
    ['an empty token', { idToken: '' }],
    ['a username against the rules', { idToken: 'google:666', username: 'ab' }],
  ])('answers 400 INVALID_REQUEST for %s', async (_name, body) => {
    const res = await google(app(), body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  it('answers 400 for a username from the profanity list at the first sign-in', async () => {
    const res = await google(app(), { idToken: 'google:777', username: 'xShitx' });
    expect(res.status).toBe(400);
  });

  it('answers 503 GOOGLE_UNAVAILABLE when GOOGLE_CLIENT_ID is not set or Google cannot be reached', async () => {
    const server = createApp({ pingDatabase: () => Promise.resolve() });
    const res = await google(server, { idToken: 'google:888', username: 'Hen_8' });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('GOOGLE_UNAVAILABLE');
    const down = createApp({
      pingDatabase: () => Promise.resolve(),
      verifyGoogleToken: () => Promise.reject(new GoogleUnavailableError('down')),
    });
    expect((await google(down, { idToken: 'google:888' })).status).toBe(503);
  });

  it('ignores a username at login, even one another account has', async () => {
    const server = app();
    await google(server, { idToken: 'google:a1', username: 'First_1' });
    await google(server, { idToken: 'google:a2', username: 'Second_2' });
    const res = await google(server, { idToken: 'google:a1', username: 'Second_2' });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('First_1');
  });

  it('counts creations toward the sign-up limit and every call toward the login limit', async () => {
    const server = createApp({
      pingDatabase: () => Promise.resolve(),
      limits: { guest: 1, perMinute: 100, login: 4 },
      verifyGoogleToken: (token) => Promise.resolve(token.slice(7)),
    });
    expect((await google(server, { idToken: 'google:b1', username: 'Hen_b1' })).status).toBe(201);
    // A login answers 200 and does not use up the sign-up limit
    expect((await google(server, { idToken: 'google:b1' })).status).toBe(200);
    const second = await google(server, { idToken: 'google:b2', username: 'Hen_b2' });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('RATE_LIMITED');
    expect((await google(server, { idToken: 'google:b1' })).status).toBe(200);
    // The 5th call is over the login limit of 4
    expect((await google(server, { idToken: 'google:b1' })).status).toBe(429);
  });

  it('shares the new-account limit with password sign-ups', async () => {
    const server = createApp({
      pingDatabase: () => Promise.resolve(),
      limits: { guest: 1, perMinute: 100, login: 100 },
      verifyGoogleToken: (token) => Promise.resolve(token.slice(7)),
    });
    const signUp = await request(server)
      .post('/api/auth/register')
      .send({ email: 'd@example.com', username: 'Hen_d1', password: 'correct horse' });
    expect(signUp.status).toBe(201);
    expect((await google(server, { idToken: 'google:d2', username: 'Hen_d2' })).status).toBe(429);
  });

  it('answers 409 when the account was taken by Google ID but cannot be found again', async () => {
    const memory = createMemoryStore();
    const store = {
      ...memory,
      findByGoogleId: () => Promise.resolve(null),
      createGoogleAccount: () => Promise.resolve('GOOGLE_TAKEN' as const),
    };
    const server = createApp({
      pingDatabase: () => Promise.resolve(),
      store,
      verifyGoogleToken: (token) => Promise.resolve(token.slice(7)),
    });
    const res = await google(server, { idToken: 'google:c1', username: 'Hen_c1' });
    expect(res.status).toBe(409);
  });

  it('logs in when the same Google account was created a moment ago by a double tap', async () => {
    const memory = createMemoryStore();
    // The first tap created the account between this tap's lookup and its insert
    let lookups = 0;
    const store = {
      ...memory,
      findByGoogleId: async (googleId: string) =>
        ++lookups === 1 ? null : memory.findByGoogleId(googleId),
    };
    const server = createApp({
      pingDatabase: () => Promise.resolve(),
      store,
      verifyGoogleToken: (token) => Promise.resolve(token.slice(7)),
    });
    await memory.createGoogleAccount(
      'k1',
      { googleId: '999', username: 'Hen_9', usernameKey: 'hen_9' },
      {} as never,
      new Date(),
    );
    const res = await google(server, { idToken: 'google:999', username: 'Hen_9' });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('Hen_9');
  });
});
