// PBI-26 against a real PostgreSQL with the migrations applied: Google sign-in, every acceptance criterion and error
// answer of POST /api/auth/google (docs/api.md, Accounts; GDD §6.1, §6.5). Google itself is replaced by a fake token
// check: "google:<id>" is a valid token of the Google account <id>, "down" means Google cannot be reached.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEVICE_COOKIE, hashDeviceKey } from './accounts.js';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { GoogleUnavailableError } from './google.js';
import { createPrismaStore } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
/** Every Google account ID of this file starts with this, so rows a stopped run left behind can be removed */
const PREFIX = 'it-google-';

beforeAll(async () => {
  await db.user.deleteMany({ where: { googleId: { startsWith: PREFIX } } });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { googleId: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: { startsWith: 'g_', endsWith: '@example.com' } } });
  await db.$disconnect();
});

const server = createApp({
  pingDatabase: () => Promise.resolve(),
  store: createPrismaStore(db),
  limits: { guest: 1_000, perMinute: 1_000, login: 1_000 },
  verifyGoogleToken: (token) => {
    if (token === 'down') return Promise.reject(new GoogleUnavailableError('down'));
    return Promise.resolve(token.startsWith('google:') ? token.slice(7) : null);
  },
});

/** A Google account ID and a username that no other test or earlier run uses */
function newGoogle() {
  const id = randomUUID().replaceAll('-', '').slice(0, 10);
  return { googleId: `${PREFIX}${id}`, token: `google:${PREFIX}${id}`, username: `G_${id}` };
}
const google = (body: object) => request(server).post('/api/auth/google').send(body);
const keyOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith(`${DEVICE_COOKIE}=`))
    ?.split(';')[0]!
    .slice(DEVICE_COOKIE.length + 1);

describe('AC 2: the first sign-in creates an account with a chosen username; later ones log in', () => {
  it('asks for a username first and stores nothing until it comes', async () => {
    const g = newGoogle();
    const res = await google({ idToken: g.token });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('USERNAME_REQUIRED');
    expect(keyOf(res)).toBeUndefined();
    expect(await db.user.count({ where: { googleId: g.googleId } })).toBe(0);
  });

  it('creates the account with the chosen username, its device key and its save', async () => {
    const g = newGoogle();
    const res = await google({ idToken: g.token, username: g.username });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: { id: expect.any(String), username: g.username, guest: false },
    });
    const user = await db.user.findUniqueOrThrow({
      where: { googleId: g.googleId },
      include: { deviceKeys: true, save: true },
    });
    expect(user.id).toBe(res.body.user.id);
    expect(user.usernameKey).toBe(g.username.toLowerCase());
    expect(user.deviceKeys.map((k) => k.hash)).toEqual([hashDeviceKey(keyOf(res)!)]);
    expect(user.save).toMatchObject({ version: 0, data: newSave() });
  });

  it('logs in on later sign-ins, gives each device its own key and keeps the others logged in', async () => {
    const g = newGoogle();
    const first = await google({ idToken: g.token, username: g.username });
    const again = await google({ idToken: g.token });
    const withOtherName = await google({ idToken: g.token, username: 'ignored_name' });
    for (const res of [again, withOtherName]) {
      expect(res.status).toBe(200);
      expect(res.body.user).toEqual({ id: first.body.user.id, username: g.username, guest: false });
    }
    const keys = await db.deviceKey.findMany({ where: { userId: first.body.user.id } });
    expect(keys).toHaveLength(3);
    for (const res of [first, again, withOtherName]) {
      const session = await request(server)
        .post('/api/session')
        .set('Cookie', `${DEVICE_COOKIE}=${keyOf(res)}`);
      expect(session.status).toBe(200);
    }
  });

  // A smoke test of the double tap: whether the requests really overlap depends on timing; the unique index on
  // google_id itself is tested directly below
  it('creates one account when the first sign-in is sent twice at the same moment', async () => {
    const g = newGoogle();
    const results = await Promise.all([
      google({ idToken: g.token, username: g.username }),
      google({ idToken: g.token, username: g.username }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 201]);
    expect(results[0]!.body.user.id).toBe(results[1]!.body.user.id);
    expect(await db.user.count({ where: { googleId: g.googleId } })).toBe(1);
  });

  it('shares usernames with password accounts and other Google accounts, ignoring case', async () => {
    const g = newGoogle();
    const password = await request(server)
      .post('/api/auth/register')
      .send({
        email: `g_${randomUUID().slice(0, 8)}@example.com`,
        username: g.username,
        password: 'correct horse',
      });
    expect(password.status).toBe(201);
    const res = await google({ idToken: g.token, username: g.username.toUpperCase() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('USERNAME_TAKEN');

    const other = newGoogle();
    const both = await Promise.all([
      google({ idToken: other.token, username: other.username }),
      google({ idToken: newGoogle().token, username: other.username.toLowerCase() }),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });
});

describe('AC 3: only the Google account ID is stored', () => {
  it('stores no email, name, picture or password for a Google account', async () => {
    const g = newGoogle();
    await google({ idToken: g.token, username: g.username });
    const user = await db.user.findUniqueOrThrow({ where: { googleId: g.googleId } });
    expect(user).toMatchObject({
      guest: false,
      googleId: g.googleId,
      email: null,
      passwordHash: null,
      username: g.username,
    });
    // Nothing of Google beyond the ID: every column of users is listed, so a new one (e.g. `picture`) fails here
    const columns = await db.$queryRaw<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'users' ORDER BY column_name`;
    expect(columns.map((c) => c.column_name)).toEqual([
      'active_session_id',
      'created_at',
      'email',
      'flagged_at',
      'google_id',
      'guest',
      'id',
      'last_seen_at',
      'password_hash',
      'username',
      'username_key',
    ]);
  });

  it('has a unique index on the Google account ID itself', async () => {
    const g = newGoogle();
    await google({ idToken: g.token, username: g.username });
    const twin = db.user.create({
      data: { guest: false, googleId: g.googleId, usernameKey: newGoogle().username.toLowerCase() },
    });
    await expect(twin).rejects.toMatchObject({ code: 'P2002' });
  });
});

describe('errors of POST /api/auth/google', () => {
  it('answers 401 INVALID_CREDENTIALS for a token that does not check out, and stores nothing', async () => {
    const res = await google({ idToken: 'forged-token', username: newGoogle().username });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(keyOf(res)).toBeUndefined();
  });

  it('answers 503 GOOGLE_UNAVAILABLE when the token cannot be checked', async () => {
    const res = await google({ idToken: 'down', username: newGoogle().username });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe('GOOGLE_UNAVAILABLE');
  });

  it.each([
    ['no token', () => ({})],
    ['a username of 2 characters', () => ({ idToken: newGoogle().token, username: 'ab' })],
    [
      'a username from the profanity list',
      () => ({ idToken: newGoogle().token, username: 'xShitx' }),
    ],
  ])('answers 400 INVALID_REQUEST for %s and stores nothing', async (_name, body) => {
    const sent = body() as { idToken?: string };
    const res = await google(sent);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    if (sent.idToken) {
      expect(await db.user.count({ where: { googleId: sent.idToken.slice(7) } })).toBe(0);
    }
  });
});
