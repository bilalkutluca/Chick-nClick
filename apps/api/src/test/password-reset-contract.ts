// Same HTTP contract runs against memory and real PostgreSQL. Resend is intercepted at fetch only.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { newSave, PASSWORD_RESET, PASSWORD_RULES } from '@chicken-farm/shared';
import type { AccountStore } from '../accounts.js';
import { createApp } from '../app.js';
import { createResetMailer } from '../reset-email.js';

export function passwordResetContract(
  makeStore: () => AccountStore,
  track: (id: string) => void = () => {},
) {
  async function setup() {
    const store = makeStore();
    let time = Date.now();
    let failDelivery = false;
    const pending: Promise<unknown>[] = [];
    const mail: { to: string[]; text: string }[] = [];
    const send = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => {
      mail.push(JSON.parse(options!.body as string) as { to: string[]; text: string });
      return new Response('{}', { status: failDelivery ? 503 : 200 });
    });
    const resetMailer = createResetMailer(
      {
        RESEND_API_KEY: 'test-key',
        PASSWORD_RESET_FROM: 'farm@example.com',
        PASSWORD_RESET_URL: 'https://farm.example/',
      },
      send,
    )!;
    const app = createApp({
      pingDatabase: async () => {},
      now: () => new Date(time),
      resetMailer,
      store: {
        ...store,
        issuePasswordReset(...args) {
          const work = store.issuePasswordReset(...args);
          pending.push(work);
          return work;
        },
      },
    });
    const suffix = randomUUID().replaceAll('-', '').slice(0, 10);
    const player = {
      email: 'reset_' + suffix + '@example.com',
      username: 'r_' + suffix,
      password: 'original password',
    };
    const registered = await request(app).post('/api/auth/register').send(player);
    expect(registered.status).toBe(201);
    track(registered.body.user.id as string);
    const settle = async () => {
      await new Promise<void>((resolve) => setImmediate(resolve));
      await Promise.allSettled(pending);
      await new Promise<void>((resolve) => setImmediate(resolve));
    };
    const reset = (email = player.email, ip = '192.0.2.1') =>
      request(app).post('/api/auth/password-reset').set('X-Forwarded-For', ip).send({ email });
    const confirm = (token: string, password = 'replacement password') =>
      request(app).post('/api/auth/password-reset/confirm').send({ token, password });
    const token = (index = mail.length - 1) => {
      const link = mail[index]!.text.match(/https:\/\/[^\s]+/)![0];
      return new URLSearchParams(new URL(link).hash.slice(1)).get('resetToken')!;
    };
    return {
      app,
      store,
      player,
      registered,
      mail,
      send,
      settle,
      reset,
      confirm,
      token,
      advance: (ms: number) => {
        time += ms;
      },
      failDelivery: () => {
        failDelivery = true;
      },
    };
  }
  const error = (response: request.Response, status: number, code: string) => {
    expect(response.status).toBe(status);
    expect(response.body).toEqual({ error: { code, message: expect.any(String) } });
    expect(response.headers['set-cookie']).toBeUndefined();
  };
  const empty = (response: request.Response) => {
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('no-store');
  };
  describe('PBI-27 acceptance criteria and API error contract', () => {
    it('AC1/AC2: sends a Resend link, changes the password once, preserves saves and revokes sessions', async () => {
      const s = await setup();
      expect(s.send).not.toHaveBeenCalled(); // No verification mail at signup.
      const cookie = ([] as string[]).concat(s.registered.headers['set-cookie'])[0]!.split(';')[0]!;
      const opened = await request(s.app).post('/api/session').set('Cookie', cookie);
      expect(opened.status).toBe(200);
      const saved = {
        ...newSave(),
        eggs: 123,
        xp: 456,
        settings: { sound: false, music: false, hints: true },
      };
      expect(
        (
          await request(s.app).put('/api/save').set('Cookie', cookie).send({
            sessionId: opened.body.sessionId,
            baseVersion: opened.body.version,
            save: saved,
          })
        ).status,
      ).toBe(200);
      empty(await s.reset(s.player.email.toUpperCase()));
      await s.settle();
      expect(s.mail).toHaveLength(1);
      expect(s.mail[0]!.to).toEqual([s.player.email]);
      const [url, options] = s.send.mock.calls[0]!;
      expect(url).toBe('https://api.resend.com/emails');
      expect(options!.headers).toMatchObject({ Authorization: 'Bearer test-key' });
      const token = s.token();
      expect(token.length).toBe(PASSWORD_RESET.tokenLength);
      const results = await Promise.all([s.confirm(token), s.confirm(token)]);
      expect(results.map((r) => r.status).sort()).toEqual([204, 401]);
      error(
        results.find((r) => r.status === 401)!,
        401,
        'INVALID_CREDENTIALS',
      );
      empty(results.find((r) => r.status === 204)!);
      error(
        await request(s.app).post('/api/session').set('Cookie', cookie),
        401,
        'UNAUTHENTICATED',
      );
      error(
        await request(s.app)
          .post('/api/auth/login')
          .send({ login: s.player.email, password: s.player.password }),
        401,
        'INVALID_CREDENTIALS',
      );
      const login = await request(s.app)
        .post('/api/auth/login')
        .send({ login: s.player.email, password: 'replacement password' });
      expect(login.status).toBe(200);
      const fresh = ([] as string[]).concat(login.headers['set-cookie'])[0]!.split(';')[0]!;
      const session = await request(s.app).post('/api/session').set('Cookie', fresh);
      expect(session.status).toBe(200);
      expect(session.body.save).toEqual(saved);
    });
    it('AC1: replaces the previous link and expires exactly at shared TTL', async () => {
      const s = await setup();
      empty(await s.reset());
      await s.settle();
      const first = s.token();
      empty(await s.reset());
      await s.settle();
      const second = s.token();
      expect(second).not.toBe(first);
      error(await s.confirm(first), 401, 'INVALID_CREDENTIALS');
      s.advance(PASSWORD_RESET.ttlMs);
      error(await s.confirm(second), 401, 'INVALID_CREDENTIALS');
    });
    it('GET never consumes the token; unknown tokens return 401', async () => {
      const s = await setup();
      await s.reset();
      await s.settle();
      error(
        await request(s.app).get('/api/auth/password-reset/confirm').query({ token: s.token() }),
        404,
        'NOT_FOUND',
      );
      error(await s.confirm('a'.repeat(PASSWORD_RESET.tokenLength)), 401, 'INVALID_CREDENTIALS');
      empty(await s.confirm(s.token()));
    });
    it('AC3: unknown and email-throttled addresses have identical 204 responses across IPs', async () => {
      const s = await setup();
      for (let i = 0; i <= PASSWORD_RESET.requestsPerEmail; i++) {
        empty(await s.reset(s.player.email.toUpperCase(), '192.0.2.' + (i + 1)));
        empty(await s.reset('unknown-' + s.player.email, '198.51.100.' + (i + 1)));
        await s.settle();
      }
      expect(s.mail).toHaveLength(PASSWORD_RESET.requestsPerEmail);
      s.advance(PASSWORD_RESET.windowMs);
      empty(await s.reset());
      await s.settle();
      expect(s.mail).toHaveLength(PASSWORD_RESET.requestsPerEmail + 1);
    });
    it('AC3: request IP limit returns 429 RATE_LIMITED and resets at the boundary', async () => {
      const s = await setup();
      for (let i = 0; i < PASSWORD_RESET.requestsPerIp; i++)
        empty(await s.reset('unknown-' + i + '@example.com'));
      error(await s.reset(), 429, 'RATE_LIMITED');
      s.advance(PASSWORD_RESET.windowMs);
      empty(await s.reset());
      await s.settle();
    });
    it('confirmation IP limit counts malformed attempts and resets at the boundary', async () => {
      const s = await setup();
      for (let i = 0; i < PASSWORD_RESET.confirmationsPerIp; i++)
        error(await s.confirm('bad'), 400, 'INVALID_REQUEST');
      error(await s.confirm('bad'), 429, 'RATE_LIMITED');
      s.advance(PASSWORD_RESET.windowMs);
      error(await s.confirm('bad'), 400, 'INVALID_REQUEST');
    });
    it.each([{}, { email: 'bad' }, { email: 42 }, { email: null }])(
      '400 INVALID_REQUEST for malformed reset body %j',
      async (body) => {
        const s = await setup();
        error(
          await request(s.app).post('/api/auth/password-reset').send(body),
          400,
          'INVALID_REQUEST',
        );
        await s.settle();
        expect(s.mail).toHaveLength(0);
      },
    );
    it.each([
      {},
      { token: 'bad', password: 'valid password' },
      { token: '!'.repeat(PASSWORD_RESET.tokenLength), password: 'valid password' },
      {
        token: 'a'.repeat(PASSWORD_RESET.tokenLength),
        password: 'x'.repeat(PASSWORD_RULES.minLength - 1),
      },
      {
        token: 'a'.repeat(PASSWORD_RESET.tokenLength),
        password: 'x'.repeat(PASSWORD_RULES.maxBytes + 1),
      },
      {
        token: 'a'.repeat(PASSWORD_RESET.tokenLength),
        password: '😀'.repeat(Math.floor(PASSWORD_RULES.maxBytes / 4) + 1),
      },
    ])('400 INVALID_REQUEST for malformed confirm body %j', async (body) => {
      const s = await setup();
      error(
        await request(s.app).post('/api/auth/password-reset/confirm').send(body),
        400,
        'INVALID_REQUEST',
      );
    });
    it('malformed JSON returns 400 INVALID_REQUEST on both routes', async () => {
      const s = await setup();
      for (const path of ['/api/auth/password-reset', '/api/auth/password-reset/confirm'])
        error(
          await request(s.app).post(path).set('Content-Type', 'application/json').send('{'),
          400,
          'INVALID_REQUEST',
        );
    });
    it('delivery failures stay private and never change the account password', async () => {
      const s = await setup();
      s.failDelivery();
      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        empty(await s.reset());
        await s.settle();
        expect(log).toHaveBeenCalledWith('Password reset delivery failed.');
        expect(log.mock.calls.flat().join(' ')).not.toContain(s.player.email);
        expect(
          (
            await request(s.app)
              .post('/api/auth/login')
              .send({ login: s.player.email, password: s.player.password })
          ).status,
        ).toBe(200);
      } finally {
        log.mockRestore();
      }
    });
    it('rejects invalid passwords without consuming a valid token and accepts the shared byte limit', async () => {
      const s = await setup();
      await s.reset();
      await s.settle();
      const token = s.token();
      error(
        await s.confirm(token, 'x'.repeat(PASSWORD_RULES.minLength - 1)),
        400,
        'INVALID_REQUEST',
      );
      const password = '😀'.repeat(Math.floor(PASSWORD_RULES.maxBytes / 4));
      empty(await s.confirm(token, password));
      expect(
        (await request(s.app).post('/api/auth/login').send({ login: s.player.email, password }))
          .status,
      ).toBe(200);
    });
    it('accepts the link just before expiry and accepts a minimum-length password', async () => {
      const s = await setup();
      await s.reset();
      await s.settle();
      s.advance(PASSWORD_RESET.ttlMs - 1);
      empty(await s.confirm(s.token(), 'x'.repeat(PASSWORD_RULES.minLength)));
    });
  });
}
