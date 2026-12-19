// Password sign-up and login of PBI-25 against the memory store (docs/api.md, Accounts; GDD §6.1).
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const app = () =>
  createApp({ pingDatabase: () => Promise.resolve(), limits: { guest: 100, perMinute: 100 } });
const SIGN_UP = { email: 'Ozan@Example.com', username: 'Ozan_1', password: 'correct horse' };

const cookieOf = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;

describe('password sign-up (PBI-25)', () => {
  it('creates a permanent account with a device key cookie', async () => {
    const res = await request(app()).post('/api/auth/register').send(SIGN_UP);
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      user: { id: expect.any(String), username: 'Ozan_1', guest: false },
    });
    expect(cookieOf(res)).toMatch(/^device_key=[\w-]+$/);
  });

  it('refuses a taken email or username, ignoring case', async () => {
    const server = app();
    await request(server).post('/api/auth/register').send(SIGN_UP);
    const email = await request(server)
      .post('/api/auth/register')
      .send({ ...SIGN_UP, email: 'OZAN@example.COM', username: 'other' });
    expect(email.status).toBe(409);
    expect(email.body.error.code).toBe('EMAIL_TAKEN');
    const name = await request(server)
      .post('/api/auth/register')
      .send({ ...SIGN_UP, email: 'other@example.com', username: 'ozan_1' });
    expect(name.status).toBe(409);
    expect(name.body.error.code).toBe('USERNAME_TAKEN');
  });

  it.each([
    ['a name from the profanity list', { username: 'xShitx' }],
    ['a short name', { username: 'ab' }],
    ['a missing email', { email: undefined }],
    ['a short password', { password: 'short' }],
  ])('answers 400 INVALID_REQUEST for %s', async (_name, change) => {
    const res = await request(app())
      .post('/api/auth/register')
      .send({ ...SIGN_UP, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_REQUEST');
  });
});

describe('password login (PBI-25)', () => {
  it.each([
    ['the email', 'ozan@example.com'],
    ['the username in another case', 'OZAN_1'],
  ])('logs in with %s on a new device; the first device stays logged in', async (_n, login) => {
    const server = app();
    const first = cookieOf(await request(server).post('/api/auth/register').send(SIGN_UP));
    const res = await request(server)
      .post('/api/auth/login')
      .send({ login, password: SIGN_UP.password });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ username: 'Ozan_1', guest: false });
    const second = cookieOf(res);
    expect(second).not.toBe(first);
    for (const cookie of [first, second]) {
      expect((await request(server).post('/api/session').set('Cookie', cookie)).status).toBe(200);
    }
  });

  it.each([
    ['a wrong password', { login: 'Ozan_1', password: 'wrong password' }],
    ['an unknown name', { login: 'nobody', password: 'correct horse' }],
  ])('answers 401 INVALID_CREDENTIALS for %s', async (_n, body) => {
    const server = app();
    await request(server).post('/api/auth/register').send(SIGN_UP);
    const res = await request(server).post('/api/auth/login').send(body);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('answers 400 for a body without login or password', async () => {
    const res = await request(app()).post('/api/auth/login').send({ login: 'x' });
    expect(res.status).toBe(400);
  });
});
