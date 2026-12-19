// PBI-25 against a real PostgreSQL with the migrations applied: password sign-up and login, every acceptance
// criterion and every error answer of the two routes (docs/api.md, Accounts; GDD §6.1).
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BCRYPT_COST } from './account-routes.js';
import { DEVICE_COOKIE, hashDeviceKey } from './accounts.js';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { createPrismaStore, MAX_DEVICE_KEYS } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const created: string[] = [];

/** Every sign-up of this file uses an email p_…@example.com: rows left by a run that was stopped are removed first */
const OWN_EMAILS = { startsWith: 'p_', endsWith: '@example.com' };

beforeAll(async () => {
  await db.user.deleteMany({ where: { email: OWN_EMAILS } });
});

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const server = createApp({
  pingDatabase: () => Promise.resolve(),
  store: createPrismaStore(db),
  limits: { guest: 1_000, perMinute: 1_000, login: 1_000 },
});

/** A sign-up that no other test or earlier run uses */
function newPlayer() {
  const id = randomUUID().replaceAll('-', '').slice(0, 10);
  return { email: `P_${id}@Example.com`, username: `Pl_${id}`, password: 'correct horse' };
}

const keyOf = (res: request.Response) =>
  ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith(`${DEVICE_COOKIE}=`))
    ?.split(';')[0]!
    .slice(DEVICE_COOKIE.length + 1);

async function register(body: object) {
  const res = await request(server).post('/api/auth/register').send(body);
  if (res.status === 201) created.push(res.body.user.id);
  return res;
}
const login = (body: object) => request(server).post('/api/auth/login').send(body);

describe('AC 1: email is required; passwords are stored only as bcrypt hashes', () => {
  it('stores the account with a bcrypt hash, the email in lower case and the key of the device', async () => {
    const player = newPlayer();
    const res = await register(player);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: { id: expect.any(String), username: player.username, guest: false },
    });
    const user = await db.user.findUniqueOrThrow({
      where: { id: res.body.user.id },
      include: { deviceKeys: true, save: true },
    });
    expect(user).toMatchObject({
      guest: false,
      email: player.email.toLowerCase(),
      username: player.username,
      usernameKey: player.username.toLowerCase(),
    });
    expect(user.passwordHash).toMatch(new RegExp(`^\\$2[aby]\\$${BCRYPT_COST}\\$`));
    expect(user.passwordHash).not.toContain(player.password);
    expect(await bcrypt.compare(player.password, user.passwordHash!)).toBe(true);
    expect(user.deviceKeys.map((k) => k.hash)).toEqual([hashDeviceKey(keyOf(res)!)]);
    expect(user.save).toMatchObject({ version: 0, data: newSave() });
  });

  it.each([
    ['no email', { email: undefined }],
    ['an invalid email', { email: 'not-an-email' }],
    ['a password under 8 characters', { password: 'short' }],
    ['a password over 72 bytes', { password: 'ş'.repeat(40) }],
  ])('answers 400 INVALID_REQUEST for %s and stores nothing', async (_name, change) => {
    const player = newPlayer();
    const res = await register({ ...player, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
    expect(
      await db.user.findUnique({ where: { usernameKey: player.username.toLowerCase() } }),
    ).toBeNull();
  });
});

describe('AC 2: usernames follow the rules, are unique ignoring case and pass the profanity list', () => {
  it.each([
    ['2 characters', 'ab'],
    ['17 characters', 'a'.repeat(17)],
    ['a Turkish letter', 'özlem_1'],
    ['a space', 'two words'],
    ['a word of the profanity list', 'xShitx'],
    ['a Turkish word of the list', 'orospu_9'],
  ])('answers 400 INVALID_REQUEST for a name with %s', async (_name, username) => {
    const res = await register({ ...newPlayer(), username });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  it('allows a name of exactly 3 and of exactly 16 characters', async () => {
    // 3 characters from a–z and 0–9: 46,656 names, and leftovers of a stopped run are removed in beforeAll
    const short = await register({
      ...newPlayer(),
      username: Math.random().toString(36).slice(2, 5),
    });
    const long = await register({
      ...newPlayer(),
      username: `L${randomUUID().replaceAll('-', '').slice(0, 15)}`,
    });
    expect([short.status, long.status]).toEqual([201, 201]);
  });

  it('answers 409 USERNAME_TAKEN for the same name in another case, and EMAIL_TAKEN for the same email', async () => {
    const player = newPlayer();
    expect((await register(player)).status).toBe(201);
    const name = await register({ ...newPlayer(), username: player.username.toUpperCase() });
    expect(name.status).toBe(409);
    expect(name.body.error.code).toBe('USERNAME_TAKEN');
    const sameEmail = await register({ ...newPlayer(), email: player.email.toUpperCase() });
    expect(sameEmail.status).toBe(409);
    expect(sameEmail.body.error.code).toBe('EMAIL_TAKEN');
    // Both taken: the email is named first
    const both = await register({ ...player, username: player.username.toLowerCase() });
    expect(both.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('has unique indexes on the email and the username key, whatever the code checks first', async () => {
    const player = newPlayer();
    const first = await register(player);
    const row = {
      email: newPlayer().email.toLowerCase(),
      usernameKey: player.username.toLowerCase(),
    };
    await expect(db.user.create({ data: row })).rejects.toMatchObject({ code: 'P2002' });
    const sameEmail = {
      email: player.email.toLowerCase(),
      usernameKey: newPlayer().username.toLowerCase(),
    };
    await expect(db.user.create({ data: sameEmail })).rejects.toMatchObject({ code: 'P2002' });
    expect(first.status).toBe(201);
  });

  it('accepts only one of two sign-ups with the same name sent at the same moment', async () => {
    const username = newPlayer().username;
    const results = await Promise.all([
      register({ ...newPlayer(), username }),
      register({ ...newPlayer(), username: username.toLowerCase() }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.error.code).toBe('USERNAME_TAKEN');
    expect(await db.user.count({ where: { usernameKey: username.toLowerCase() } })).toBe(1);
  });
});

describe('AC 3: login works with the email or the username', () => {
  it.each([
    ['the email', (p: ReturnType<typeof newPlayer>) => p.email],
    ['the email in another case', (p: ReturnType<typeof newPlayer>) => p.email.toUpperCase()],
    ['the username', (p: ReturnType<typeof newPlayer>) => p.username],
    ['the username in another case', (p: ReturnType<typeof newPlayer>) => p.username.toLowerCase()],
  ])('logs in with %s and gives this device its own key', async (_name, name) => {
    const player = newPlayer();
    const signUp = await register(player);
    const res = await login({ login: name(player), password: player.password });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      user: { id: signUp.body.user.id, username: player.username, guest: false },
    });
    const keys = await db.deviceKey.findMany({ where: { userId: signUp.body.user.id } });
    expect(keys.map((k) => k.hash).sort()).toEqual(
      [hashDeviceKey(keyOf(signUp)!), hashDeviceKey(keyOf(res)!)].sort(),
    );
    // Both devices are logged in
    for (const key of [keyOf(signUp), keyOf(res)]) {
      const session = await request(server)
        .post('/api/session')
        .set('Cookie', `${DEVICE_COOKIE}=${key}`);
      expect(session.status).toBe(200);
    }
  });

  it.each([
    [
      'a wrong password',
      (p: ReturnType<typeof newPlayer>) => ({ login: p.username, password: 'wrong horse' }),
    ],
    [
      'an unknown username',
      () => ({ login: `nobody_${randomUUID().slice(0, 6)}`, password: 'correct horse' }),
    ],
    [
      'an unknown email',
      () => ({ login: `nobody_${randomUUID().slice(0, 6)}@example.com`, password: 'x1234567' }),
    ],
  ])('answers 401 INVALID_CREDENTIALS for %s and sets no cookie', async (_name, body) => {
    const player = newPlayer();
    await register(player);
    const res = await login(body(player));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(keyOf(res)).toBeUndefined();
  });

  it('answers 401 for an account with an email but no password (a Google account), even with the dummy hash input', async () => {
    const email = newPlayer().email.toLowerCase();
    const user = await db.user.create({ data: { guest: false, email } });
    created.push(user.id);
    // 'no account has this password' is what the route compares unknown names against
    const res = await login({ login: email, password: 'no account has this password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('answers 400 INVALID_REQUEST for a login body without a password', async () => {
    const res = await login({ login: 'someone' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });

  // 1 sign-up and 20 logins at bcrypt cost 10: more than the default 5 s on a slow runner
  it(
    `keeps the newest ${MAX_DEVICE_KEYS} device keys of an account`,
    { timeout: 30_000 },
    async () => {
      const player = newPlayer();
      const signUp = await register(player);
      let last = '';
      for (let i = 0; i < MAX_DEVICE_KEYS; i++) {
        last = keyOf(await login({ login: player.username, password: player.password }))!;
      }
      const keys = await db.deviceKey.findMany({ where: { userId: signUp.body.user.id } });
      expect(keys).toHaveLength(MAX_DEVICE_KEYS);
      expect(keys.map((k) => k.hash)).toContain(hashDeviceKey(last));
      expect(keys.map((k) => k.hash)).not.toContain(hashDeviceKey(keyOf(signUp)!));
    },
  );
});
