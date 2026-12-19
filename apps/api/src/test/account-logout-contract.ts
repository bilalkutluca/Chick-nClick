// PBI-43: "Log out" (GDD §1, docs/api.md), the same HTTP contract against memory and PostgreSQL.
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { hashDeviceKey, type AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

export function accountLogoutContract(store: AccountStore, created: string[]) {
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    limits: { guest: 100, perMinute: 1000, login: 100 },
  });
  const run = Math.random().toString(36).slice(2, 8);
  let counter = 0;
  const cookieOf = (res: request.Response) =>
    ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
  const logout = (cookie?: string) => {
    const req = request(server).post('/api/auth/logout');
    return cookie ? req.set('Cookie', cookie) : req;
  };
  const opens = async (cookie: string) =>
    (await request(server).post('/api/session').set('Cookie', cookie)).status;

  /** A password account, signed in on one device */
  async function account() {
    counter += 1;
    const body = {
      email: `out-${run}-${counter}@example.com`,
      username: `Out${run}${counter}`,
      password: 'correct horse battery',
    };
    const res = await request(server).post('/api/auth/register').send(body);
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
    return { ...body, id: res.body.user.id as string, cookie: cookieOf(res) };
  }
  const login = async (a: { username: string; password: string }) => {
    const res = await request(server)
      .post('/api/auth/login')
      .send({ login: a.username, password: a.password });
    expect(res.status).toBe(200);
    return cookieOf(res);
  };

  describe('log out (PBI-43, GDD §1)', () => {
    it('needs a signed-in device', async () => {
      const res = await logout();
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
      expect((await logout('device_key=nothing')).status).toBe(401);
    });

    it('refuses a guest, whose device key is the only way back to its game', async () => {
      const guest = await request(server).post('/api/auth/guest');
      created.push(guest.body.user.id);
      const cookie = cookieOf(guest);
      const res = await logout(cookie);
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('GUEST_NOT_ALLOWED');
      expect(await opens(cookie)).toBe(200);
    });

    it('forgets the account on this device: 204, the cookie is cleared and the key stops working', async () => {
      const a = await account();
      const res = await logout(a.cookie);
      expect(res.status).toBe(204);
      const cleared = (
        ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0] ?? ''
      ).toLowerCase();
      expect(cleared).toContain('device_key=;');
      expect(cleared).toContain('path=/api');
      expect(await opens(a.cookie)).toBe(401);
      expect(await store.findByDeviceKey(hashDeviceKey(a.cookie.split('=')[1]!))).toBeNull();
    });

    it('keeps the account and its other devices: logging in again opens the same game', async () => {
      const a = await account();
      const other = await login(a);
      expect((await logout(a.cookie)).status).toBe(204);
      expect(await opens(other)).toBe(200);
      const again = await login(a);
      const session = await request(server).post('/api/session').set('Cookie', again);
      expect(session.body.user.id).toBe(a.id);
    });
  });
}
