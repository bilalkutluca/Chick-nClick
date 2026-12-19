import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { PASSWORD_RESET, isResetUnexpired, passwordResetConfirmSchema } from '@chicken-farm/shared';
import { createApp } from './app.js';
import { createMemoryStore } from './memory-store.js';
import { createResetMailer } from './reset-email.js';
const account = { email: 'player@example.com', username: 'player', password: 'original password' };
async function setup() {
  let time = Date.now();
  const sent: { email: string; token: string }[] = [];
  const app = createApp({
    pingDatabase: async () => {},
    store: createMemoryStore(),
    now: () => new Date(time),
    resetMailer: async (email, token) => {
      sent.push({ email, token });
    },
  });
  const registered = await request(app).post('/api/auth/register').send(account);
  const reset = (email = account.email) =>
    request(app).post('/api/auth/password-reset').send({ email });
  const confirm = (token: string) =>
    request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token, password: 'replacement password' });
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  return {
    app,
    sent,
    reset,
    confirm,
    flush,
    registered,
    advance: (ms: number) => {
      time += ms;
    },
  };
}
describe('PBI-27 recovery', () => {
  it('changes the password once, revokes old devices, and accepts the new login', async () => {
    const s = await setup();
    expect((await s.reset('PLAYER@EXAMPLE.COM')).status).toBe(204);
    await s.flush();
    const token = s.sent[0]!.token;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const results = await Promise.all([s.confirm(token), s.confirm(token)]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 401]);
    const cookie = ([] as string[]).concat(s.registered.headers['set-cookie'])[0]!.split(';')[0]!;
    expect((await request(s.app).post('/api/session').set('Cookie', cookie)).status).toBe(401);
    expect(
      (
        await request(s.app)
          .post('/api/auth/login')
          .send({ login: account.email, password: account.password })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(s.app)
          .post('/api/auth/login')
          .send({ login: account.email, password: 'replacement password' })
      ).status,
    ).toBe(200);
  });
  it('replaces previous links and rejects expiry at the exact boundary', async () => {
    const s = await setup();
    await s.reset();
    await s.flush();
    const first = s.sent[0]!.token;
    await s.reset();
    await s.flush();
    expect((await s.confirm(first)).status).toBe(401);
    s.advance(PASSWORD_RESET.ttlMs);
    expect((await s.confirm(s.sent[1]!.token)).status).toBe(401);
  });
  it('returns identical empty responses and throttles all addresses equally', async () => {
    const s = await setup();
    for (let i = 0; i < PASSWORD_RESET.requestsPerIp; i++) {
      const response = await s.reset(i % 2 ? 'unknown@example.com' : account.email);
      expect([response.status, response.text, response.headers['set-cookie']]).toEqual([
        204,
        '',
        undefined,
      ]);
    }
    await s.flush();
    expect(s.sent).toHaveLength(PASSWORD_RESET.requestsPerEmail);
    expect((await s.reset()).status).toBe(429);
    s.advance(PASSWORD_RESET.windowMs);
    expect((await s.reset()).status).toBe(204);
  });
  it('validates bodies, UTF-8 password bytes, and pure expiry logic', async () => {
    expect(
      passwordResetConfirmSchema.safeParse({ token: 'x', password: '😀'.repeat(20) }).success,
    ).toBe(false);
    expect(isResetUnexpired(100, 99)).toBe(true);
    expect(isResetUnexpired(100, 100)).toBe(false);
    expect(isResetUnexpired(NaN, 0)).toBe(false);
    const s = await setup();
    expect((await s.confirm('bad')).status).toBe(400);
    expect((await s.reset('bad')).status).toBe(400);
    expect((await s.confirm('a'.repeat(43))).status).toBe(401);
  });
  it('uses Resend with a trusted HTTPS fragment link, handles provider failure and validates config', async () => {
    expect(createResetMailer({})).toBeUndefined();
    expect(() => createResetMailer({ RESEND_API_KEY: 'key' })).toThrow();
    const env = {
      RESEND_API_KEY: 'key',
      PASSWORD_RESET_FROM: 'game@example.com',
      PASSWORD_RESET_URL: 'https://game.example/',
    };
    expect(() =>
      createResetMailer({ ...env, PASSWORD_RESET_URL: 'http://evil.example/' }),
    ).toThrow();
    const send = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}'));
    await createResetMailer(env, send)!(account.email, 'secret');
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(JSON.parse(options!.body as string).text).toContain(
      'https://game.example/#resetToken=secret',
    );
    send.mockResolvedValue(new Response('', { status: 500 }));
    await expect(createResetMailer(env, send)!(account.email, 'secret')).rejects.toThrow();
  });
});

it('hides request storage failures and returns a bare 500 for unexpected confirmation failures', async () => {
  const store = createMemoryStore();
  const detail = 'private database detail';
  vi.spyOn(store, 'issuePasswordReset').mockRejectedValue(new Error(detail));
  vi.spyOn(store, 'consumePasswordReset').mockRejectedValue(new Error(detail));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const app = createApp({ pingDatabase: async () => {}, store, resetMailer: async () => {} });
    const reset = await request(app)
      .post('/api/auth/password-reset')
      .send({ email: account.email });
    expect([reset.status, reset.text]).toEqual([204, '']);
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(log).toHaveBeenCalledWith('Password reset delivery failed.');
    const confirm = await request(app)
      .post('/api/auth/password-reset/confirm')
      .send({ token: 'a'.repeat(PASSWORD_RESET.tokenLength), password: 'replacement password' });
    expect(confirm.status).toBe(500);
    expect(confirm.text).toBe('Internal Server Error');
    expect(confirm.text).not.toContain(detail);
    expect(confirm.headers['set-cookie']).toBeUndefined();
  } finally {
    log.mockRestore();
  }
});
