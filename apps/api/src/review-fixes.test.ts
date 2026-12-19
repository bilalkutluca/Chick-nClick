// What the code review of PBI-23 (#239) asked for: limits, error answers without internals, and the cookie reader.
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it, vi } from 'vitest';
import { readCookie, type AccountStore } from './accounts.js';
import { createApp } from './app.js';
import { createMemoryStore } from './memory-store.js';
import { rateLimit } from './rate-limit.js';

const up = () => Promise.resolve();

async function guest(server: ReturnType<typeof createApp>) {
  const res = await request(server).post('/api/auth/guest');
  const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
  const session = await request(server).post('/api/session').set('Cookie', cookie);
  return {
    cookie,
    sessionId: session.body.sessionId as string,
    version: session.body.version as number,
  };
}

describe('limits and error answers (#239)', () => {
  it('answers 429 RATE_LIMITED once an IP has created too many guests', async () => {
    const server = createApp({ pingDatabase: up, limits: { guest: 2, perMinute: 100 } });
    expect((await request(server).post('/api/auth/guest')).status).toBe(201);
    expect((await request(server).post('/api/auth/guest')).status).toBe(201);
    const third = await request(server).post('/api/auth/guest');
    expect(third.status).toBe(429);
    expect(third.body).toEqual({ error: { code: 'RATE_LIMITED', message: expect.any(String) } });
    // Another IP behind Render's proxy is counted on its own
    const other = await request(server)
      .post('/api/auth/guest')
      .set('X-Forwarded-For', '203.0.113.9');
    expect(other.status).toBe(201);
  });

  it('answers 429 RATE_LIMITED once an IP has opened and saved too often in a minute', async () => {
    const server = createApp({ pingDatabase: up, limits: { guest: 10, perMinute: 2 } });
    // guest() opens one session: the first of the 2 requests a minute
    const { cookie, sessionId, version } = await guest(server);
    const send = () =>
      request(server)
        .put('/api/save')
        .set('Cookie', cookie)
        .send({ sessionId, baseVersion: version, save: newSave() });
    expect((await send()).status).toBe(200);
    const third = await send();
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMITED');
    expect((await request(server).post('/api/session').set('Cookie', cookie)).status).toBe(429);
  });

  it('answers 400 INVALID_REQUEST for a body that is not JSON or far too large', async () => {
    const server = createApp({ pingDatabase: up });
    const { cookie } = await guest(server);
    const broken = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .set('Content-Type', 'application/json')
      .send('{"sessionId":');
    expect(broken.status).toBe(400);
    expect(broken.body.error.code).toBe('INVALID_REQUEST');
    const huge = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ padding: 'x'.repeat(100_000) });
    expect(huge.status).toBe(400);
    expect(huge.body.error.code).toBe('INVALID_REQUEST');
  });

  it('answers STALE_VERSION, not a server error, for a base version above the 32-bit column', async () => {
    const server = createApp({ pingDatabase: up });
    const { cookie, sessionId } = await guest(server);
    const res = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId, baseVersion: 2 ** 31, save: newSave() });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STALE_VERSION');
  });

  it('answers a bare 500 without internals when the store fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const store: AccountStore = {
      ...createMemoryStore(),
      createGuest: () => Promise.reject(new Error('connect ECONNREFUSED ep-secret-host.neon.tech')),
    };
    const res = await request(createApp({ pingDatabase: up, store })).post('/api/auth/guest');
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('neon.tech');
    expect(res.text).not.toContain('at ');
  });
});

describe('rateLimit', () => {
  it('starts a new window after windowMs', () => {
    let time = 0;
    const limit = rateLimit({ max: 1, windowMs: 1000, now: () => time });
    const req = { ip: '198.51.100.1' } as Parameters<typeof limit>[0];
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const next = vi.fn();
    const call = () => limit(req, res as unknown as Parameters<typeof limit>[1], next);
    call();
    call();
    expect(next).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(429);
    time = 1000;
    call();
    expect(next).toHaveBeenCalledTimes(2);
  });
});

describe('readCookie', () => {
  it.each([
    [undefined, null],
    ['', null],
    ['device_key=abc', 'abc'],
    ['theme=dark; device_key=abc; other=1', 'abc'],
    ['device_key_old=x; device_key=abc', 'abc'],
    ['device_key=', null],
    ['device_key', null],
  ])('%s → %s', (header, value) => {
    expect(readCookie(header, 'device_key')).toBe(value);
  });
});
