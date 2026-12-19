// What the code review of PBI-25 (#253) asked for: byte limits, login limits per IP and per account, own sign-up
// limit, and accounts without a password.
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';

const SIGN_UP = { email: 'ozan@example.com', username: 'Ozan_1', password: 'correct horse' };
const app = (limits = { guest: 100, perMinute: 100, login: 100 }) =>
  createApp({ pingDatabase: () => Promise.resolve(), limits });

describe('the review fixes of PBI-25 (#253)', () => {
  it('refuses a password over the 72 bytes bcrypt reads, even under 72 characters', async () => {
    // 40 × "ş" is 40 characters but 80 bytes in UTF-8
    const long = 'ş'.repeat(40);
    expect(long.length).toBeLessThanOrEqual(72);
    const server = app();
    const res = await request(server)
      .post('/api/auth/register')
      .send({ ...SIGN_UP, password: long });
    expect(res.status).toBe(400);
    const login = await request(server)
      .post('/api/auth/login')
      .send({ login: 'x', password: long });
    expect(login.status).toBe(400);
  });

  it('refuses an email or login over 254 characters', async () => {
    const email = `${'a'.repeat(250)}@b.co`;
    const res = await request(app())
      .post('/api/auth/register')
      .send({ ...SIGN_UP, email });
    expect(res.status).toBe(400);
  });

  it('answers 401 for a login on an account that has no password (a guest)', async () => {
    const server = app();
    await request(server).post('/api/auth/guest');
    const res = await request(server)
      .post('/api/auth/login')
      .send({ login: 'anything', password: 'whatever1' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('counts sign-ups apart from guests: a full guest limit leaves sign-up open', async () => {
    const server = app({ guest: 1, perMinute: 100, login: 100 });
    expect((await request(server).post('/api/auth/guest')).status).toBe(201);
    expect((await request(server).post('/api/auth/guest')).status).toBe(429);
    expect((await request(server).post('/api/auth/register').send(SIGN_UP)).status).toBe(201);
  });

  it('answers 429 after 10 failed logins for one account, from any IP, even with the right password', async () => {
    const server = app();
    await request(server).post('/api/auth/register').send(SIGN_UP);
    for (let i = 0; i < 10; i++) {
      const res = await request(server)
        .post('/api/auth/login')
        .set('X-Forwarded-For', `198.51.100.${i}`)
        .send({ login: 'ozan_1', password: 'wrong password' });
      expect(res.status).toBe(401);
    }
    const blocked = await request(server)
      .post('/api/auth/login')
      .send({ login: 'OZAN_1', password: SIGN_UP.password });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('RATE_LIMITED');
    // Another account is not affected
    const other = await request(server)
      .post('/api/auth/login')
      .send({ login: 'someone_else', password: 'whatever1' });
    expect(other.status).toBe(401);
  });

  it('forgets the failures of an account after a correct login', async () => {
    const server = app();
    await request(server).post('/api/auth/register').send(SIGN_UP);
    const login = (password: string) =>
      request(server).post('/api/auth/login').send({ login: 'Ozan_1', password });
    for (let i = 0; i < 9; i++) await login('wrong password');
    expect((await login(SIGN_UP.password)).status).toBe(200);
    for (let i = 0; i < 9; i++) expect((await login('wrong password')).status).toBe(401);
  });

  it('answers 429 on its own sign-up limit', async () => {
    const server = app({ guest: 1, perMinute: 100, login: 100 });
    expect((await request(server).post('/api/auth/register').send(SIGN_UP)).status).toBe(201);
    const second = await request(server)
      .post('/api/auth/register')
      .send({ ...SIGN_UP, email: 'other@example.com', username: 'other_1' });
    expect(second.status).toBe(429);
    expect(second.body.error.code).toBe('RATE_LIMITED');
  });

  it('counts only created accounts toward the sign-up limit, not refused tries (#421)', async () => {
    const server = app({ guest: 1, perMinute: 100, login: 100 });
    for (let i = 0; i < 5; i++) {
      const refused = await request(server)
        .post('/api/auth/register')
        .send({ ...SIGN_UP, username: 'ab' });
      expect(refused.status).toBe(400);
    }
    expect((await request(server).post('/api/auth/register').send(SIGN_UP)).status).toBe(201);
    const next = await request(server)
      .post('/api/auth/register')
      .send({ ...SIGN_UP, email: 'b@example.com', username: 'other_1' });
    expect(next.status).toBe(429);
  });

  it('compares a password once even for an unknown name, so the time does not tell it apart', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');
    try {
      const res = await request(app())
        .post('/api/auth/login')
        .send({ login: 'nobody_here', password: 'whatever1' });
      expect(res.status).toBe(401);
      expect(compare).toHaveBeenCalledTimes(1);
    } finally {
      compare.mockRestore();
    }
  });

  it('answers 429 once one IP has tried too many logins', async () => {
    const server = app({ guest: 100, perMinute: 100, login: 2 });
    const login = () =>
      request(server).post('/api/auth/login').send({ login: 'nobody', password: 'whatever1' });
    expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(401);
    expect((await login()).status).toBe(429);
  });
});
