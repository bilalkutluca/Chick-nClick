// PBI-30: a bug in the plausibility check must never cost a player the save, nor flag them (GDD §6.2: wiping an honest
// player's progress for a mistake in a formula is worse than a cheat getting through).
import request from 'supertest';
import { newSave } from '@chicken-farm/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { createMemoryStore } from './memory-store.js';

vi.mock('@chicken-farm/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@chicken-farm/shared')>()),
  checkSave: () => {
    throw new TypeError('a bug in the check');
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
});

it('keeps the save and flags nobody when the check itself fails, and says so in the log', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const store = createMemoryStore();
  const server = createApp({ pingDatabase: () => Promise.resolve(), store });
  const guest = await request(server).post('/api/auth/guest');
  const cookie = ([] as string[]).concat(guest.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
  const session = await request(server).post('/api/session').set('Cookie', cookie);

  const saved = await request(server)
    .put('/api/save')
    .set('Cookie', cookie)
    .send({
      sessionId: session.body.sessionId,
      baseVersion: session.body.version,
      save: { ...newSave(), eggs: 42, xp: 42 },
    });

  expect(saved.status).toBe(200);
  expect(saved.body.flagged).toBe(false);
  expect(error).toHaveBeenCalledWith(
    expect.stringContaining('plausibility check failed'),
    expect.any(TypeError),
  );
  const loaded = await request(server).post('/api/session').set('Cookie', cookie);
  expect(loaded.body).toMatchObject({ save: { eggs: 42 }, flagged: false });
  expect(await store.listFlagLogs(guest.body.user.id)).toEqual([]);
});
