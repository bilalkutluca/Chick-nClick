// The user in the answer of POST /api/session (PBI-34, ADR 0003): a device that only opens the game learns from it
// whether to offer "Save your account", and which account its local copy belongs to.
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const app = () => createApp({ pingDatabase: () => Promise.resolve() });

function deviceCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('device_key='));
  if (!cookie) throw new Error('No device_key cookie');
  return cookie.split(';')[0]!;
}

describe('the user of POST /api/session (ADR 0003)', () => {
  it('names a guest: its id, no username, guest true', async () => {
    const server = app();
    const guest = await request(server).post('/api/auth/guest');
    const session = await request(server).post('/api/session').set('Cookie', deviceCookie(guest));
    expect(session.status).toBe(200);
    expect(session.body.user).toEqual({ id: guest.body.user.id, username: null, guest: true });
  });

  it('names a password account: its username and guest false', async () => {
    const server = app();
    const registered = await request(server).post('/api/auth/register').send({
      email: 'hen@example.com',
      username: 'Hen_1',
      password: 'correct horse battery',
    });
    expect(registered.status).toBe(201);
    const session = await request(server)
      .post('/api/session')
      .set('Cookie', deviceCookie(registered));
    expect(session.body.user).toEqual({
      id: registered.body.user.id,
      username: 'Hen_1',
      guest: false,
    });
  });

  it('turns from guest to permanent when the guest links an account, with the same id', async () => {
    const server = app();
    const guest = await request(server).post('/api/auth/guest');
    const cookie = deviceCookie(guest);
    const linked = await request(server).post('/api/auth/link').set('Cookie', cookie).send({
      method: 'password',
      email: 'rooster@example.com',
      username: 'Rooster',
      password: 'correct horse battery',
    });
    expect(linked.status).toBe(200);
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    expect(session.body.user).toEqual({
      id: guest.body.user.id,
      username: 'Rooster',
      guest: false,
    });
  });

  it('does not tell anyone else: no device key, no user', async () => {
    const res = await request(app()).post('/api/session');
    expect(res.status).toBe(401);
    expect(res.body.user).toBeUndefined();
  });
});
