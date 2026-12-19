// The guest flow of PBI-23 against the memory store (docs/api.md, "Opening the game", "Opened on another device").
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const app = () => createApp({ pingDatabase: () => Promise.resolve() });

/** The device key cookie of a response, as the browser would send it back */
function deviceCookie(res: request.Response): string {
  const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = cookies.find((c) => c.startsWith('device_key='));
  if (!cookie) throw new Error('No device_key cookie');
  return cookie.split(';')[0]!;
}

describe('guest accounts and the single active session (PBI-23)', () => {
  it('creates a guest with a device key cookie and no login', async () => {
    const res = await request(app()).post('/api/auth/guest');
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ user: { id: expect.any(String), username: null, guest: true } });
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!;
    expect(cookie).toMatch(/^device_key=[\w-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api/);
  });

  it('opens a session on the new save and saves on it', async () => {
    const server = app();
    const cookie = deviceCookie(await request(server).post('/api/auth/guest'));
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    expect(session.status).toBe(200);
    expect(session.body).toMatchObject({
      version: 1,
      save: newSave(),
      offline: null,
      flagged: false,
    });

    const saved = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId: session.body.sessionId, baseVersion: 1, save: { ...newSave(), eggs: 5 } });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ version: 2, savedAt: expect.any(Number), flagged: false });
  });

  it('rejects the next save of the old device once the game is opened again', async () => {
    const server = app();
    const cookie = deviceCookie(await request(server).post('/api/auth/guest'));
    const a = await request(server).post('/api/session').set('Cookie', cookie);
    const b = await request(server).post('/api/session').set('Cookie', cookie);

    const fromA = await request(server)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId: a.body.sessionId, baseVersion: b.body.version, save: newSave() });
    expect(fromA.status).toBe(409);
    expect(fromA.body.error.code).toBe('SESSION_REPLACED');
  });

  it('keeps guests out of the friend routes', async () => {
    const server = app();
    const cookie = deviceCookie(await request(server).post('/api/auth/guest'));
    const res = await request(server).post('/api/friends/requests').set('Cookie', cookie).send({});
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('GUEST_NOT_ALLOWED');
  });
});
