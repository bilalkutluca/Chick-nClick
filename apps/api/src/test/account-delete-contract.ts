// PBI-33: "Delete account" (GDD §6.5), the same HTTP contract against memory and PostgreSQL.
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { hashDeviceKey, newDeviceKey, type AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

/** A claim no other test makes, so its row of the flag log can be found and removed again */
export const MARKER_DELETE_POINTS = 987_655;

/** New for each run, so a run that was cut short cannot leave an account that makes the next one fail */
const run = Math.random().toString(36).slice(2, 8);
const SIGN_UP = {
  email: `hen-${run}@example.com`,
  username: `Hen_${run}`,
  password: 'correct horse battery',
};

export function accountDeleteContract(store: AccountStore, created: string[]) {
  let time = Date.parse('2026-11-21T12:00:00Z');
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => new Date(time),
    limits: { guest: 100, perMinute: 1000 },
  });
  const cookieOf = (res: request.Response) =>
    ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;

  async function guest() {
    const res = await request(server).post('/api/auth/guest');
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
    const cookie = cookieOf(res);
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    return { id: res.body.user.id as string, cookie, session: session.body };
  }
  const del = (cookie?: string) => {
    const req = request(server).delete('/api/account');
    return cookie ? req.set('Cookie', cookie) : req;
  };
  const exists = async (cookie: string) =>
    (await request(server).post('/api/session').set('Cookie', cookie)).status === 200;

  describe('delete account (PBI-33, GDD §6.5)', () => {
    it('needs a signed-in device and deletes nothing without one', async () => {
      const g = await guest();
      const none = await del();
      expect(none.status).toBe(401);
      expect(none.body.error.code).toBe('UNAUTHENTICATED');
      expect((await del('device_key=nothing')).status).toBe(401);
      expect(await exists(g.cookie)).toBe(true);
    });

    it('deletes a guest at once: 204, and its device key stops working for every route', async () => {
      const g = await guest();
      const res = await del(g.cookie);
      expect(res.status).toBe(204);
      expect(res.text).toBe('');
      expect((await request(server).post('/api/session').set('Cookie', g.cookie)).status).toBe(401);
      const put = await request(server).put('/api/save').set('Cookie', g.cookie).send({});
      expect(put.status).toBe(401);
      expect(await store.findByDeviceKey(hashDeviceKey(g.cookie.split('=')[1]!))).toBeNull();
    });

    it('clears the cookie with the attributes it was set with, so the browser really drops it', async () => {
      const g = await guest();
      const cleared = (
        ([] as string[]).concat((await del(g.cookie)).headers['set-cookie'] ?? [])[0] ?? ''
      ).toLowerCase();
      expect(cleared).toContain('device_key=;');
      expect(cleared).toContain('path=/api');
      expect(cleared).toContain('httponly');
      expect(cleared).toContain('secure');
      expect(cleared).toContain('samesite=lax');
      expect(cleared).toMatch(/expires=thu, 01 jan 1970/);
    });

    it('is not repeatable: the second call has no account to delete', async () => {
      const g = await guest();
      expect((await del(g.cookie)).status).toBe(204);
      expect((await del(g.cookie)).status).toBe(401);
    });

    it('leaves every other account alone', async () => {
      const [a, b] = [await guest(), await guest()];
      expect((await del(a.cookie)).status).toBe(204);
      expect(await exists(b.cookie)).toBe(true);
    });

    it('deletes a password account with its other devices, and frees its email and username', async () => {
      const registered = await request(server).post('/api/auth/register').send(SIGN_UP);
      expect(registered.status).toBe(201);
      created.push(registered.body.user.id);
      const first = cookieOf(registered);
      const loggedIn = await request(server)
        .post('/api/auth/login')
        .send({ login: SIGN_UP.email, password: SIGN_UP.password });
      expect(loggedIn.status).toBe(200);
      const second = cookieOf(loggedIn);

      expect((await del(first)).status).toBe(204);
      // The second device is signed out too
      expect(await exists(second)).toBe(false);
      // The account cannot be logged in to
      const again = await request(server)
        .post('/api/auth/login')
        .send({ login: SIGN_UP.email, password: SIGN_UP.password });
      expect(again.status).toBe(401);
      // ...and nothing of it is left: the same email and username can be used again
      const reused = await request(server).post('/api/auth/register').send(SIGN_UP);
      expect(reused.status).toBe(201);
      expect(reused.body.user.id).not.toBe(registered.body.user.id);
      created.push(reused.body.user.id);
      expect((await del(cookieOf(reused))).status).toBe(204);
    });

    it('deletes a Google account and frees the Google ID', async () => {
      const key = newDeviceKey();
      const account = await store.createGoogleAccount(
        hashDeviceKey(key),
        { googleId: `google-${run}`, username: `Goo_${run}`, usernameKey: `goo_${run}` },
        newSave(),
        new Date(time),
      );
      if (typeof account === 'string') throw new Error(account);
      created.push(account.id);
      expect((await del(`device_key=${key}`)).status).toBe(204);
      expect(await store.findByGoogleId(`google-${run}`)).toBeNull();
    });

    it('keeps the rows of the flag log without the account (§6.5, PBI-30)', async () => {
      const g = await guest();
      const send = async (version: number, save: object) => {
        time += 15_000;
        const res = await request(server)
          .put('/api/save')
          .set('Cookie', g.cookie)
          .send({ sessionId: g.session.sessionId, baseVersion: version, save });
        expect(res.status).toBe(200);
        return res.body;
      };
      const first = await send(g.session.version, { ...newSave(), xp: 100 });
      const flagged = await send(first.version, {
        ...newSave(),
        xp: 100,
        prestigePointsTaken: MARKER_DELETE_POINTS,
      });
      expect(flagged.flagged).toBe(true);
      expect(await store.listFlagLogs(g.id)).toHaveLength(1);

      expect((await del(g.cookie)).status).toBe(204);
      expect(await store.listFlagLogs(g.id)).toEqual([]);
      expect(await store.listFlagLogs(null)).toContainEqual(
        expect.objectContaining({
          userId: null,
          reason: 'prestige-points',
          details: expect.objectContaining({ claimed: MARKER_DELETE_POINTS }),
        }),
      );
    });
  });
}
