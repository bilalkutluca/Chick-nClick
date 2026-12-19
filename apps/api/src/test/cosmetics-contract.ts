import request from 'supertest';
import { expect, it } from 'vitest';
import {
  UPGRADE_IDS,
  UPGRADES,
  newSave,
  goldenEggCeiling,
  buyCosmetic,
  equipCosmetic,
} from '@chicken-farm/shared';
import { randomUUID } from 'node:crypto';
import { createApp } from '../app.js';
import { hashDeviceKey, type AccountStore } from '../accounts.js';

export function cosmeticsContract(store: AccountStore, created: string[]) {
  const app = createApp({
    store,
    pingDatabase: async () => {},
    now: () => new Date('2026-12-14T12:00:00Z'),
    limits: { guest: 100, perMinute: 120 },
  });
  const start = async () => {
    const guest = await request(app).post('/api/auth/guest');
    expect(guest.status).toBe(201);
    const id = guest.body.user.id as string;
    created.push(id);
    const cookie = ([] as string[]).concat(guest.headers['set-cookie'])[0]!.split(';')[0]!;
    const session = await request(app).post('/api/session').set('Cookie', cookie);
    expect(session.status).toBe(200);
    return { id, cookie, session: session.body };
  };
  it('persists a legitimate purchase/equip across sessions and an authenticated second device without false flags', async () => {
    const { id, cookie, session } = await start();
    const complete = {
      ...newSave(),
      xp: 1e24,
      upgrades: Object.fromEntries(UPGRADE_IDS.map((key) => [key, UPGRADES[key].maxTier])),
    };
    const save = equipCosmetic(
      buyCosmetic({ ...complete, goldenEggs: goldenEggCeiling(complete) }, 'meadow'),
      'meadow',
    );
    const put = await request(app)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId: session.sessionId, baseVersion: session.version, save });
    expect(put.status).toBe(200);
    expect(put.body.flagged).toBe(false);
    expect(await store.listFlagLogs(id)).toEqual([]);
    // Successful login attaches a device key through this same store operation.
    const secondKey = randomUUID();
    await store.addDeviceKey(id, hashDeviceKey(secondKey));
    const loaded = await request(app).post('/api/session').set('Cookie', `device_key=${secondKey}`);
    expect(loaded.status).toBe(200);
    expect(loaded.body.save).toEqual(save);
    expect(loaded.body.flagged).toBe(false);
  });
  it.each([
    { markers: { 'cosmetic:unknown': 1 }, unlocked: true },
    { markers: { 'cosmetic:meadow': 3 }, unlocked: true },
    { markers: { 'cosmetic:meadow': 2, 'cosmetic:royal': 2 }, unlocked: true },
    { markers: { 'cosmetic:meadow': 2 }, unlocked: false },
  ])(
    'accepts and flags invalid cosmetics while preserving the raw collection: %j',
    async ({ markers, unlocked }) => {
      const { id, cookie, session } = await start();
      const save = {
        ...session.save,
        xp: 1e24,
        upgrades: {
          ...(unlocked
            ? Object.fromEntries(UPGRADE_IDS.map((key) => [key, UPGRADES[key].maxTier]))
            : {}),
          ...markers,
        },
      };
      save.goldenEggs = goldenEggCeiling(save);
      const put = await request(app)
        .put('/api/save')
        .set('Cookie', cookie)
        .send({ sessionId: session.sessionId, baseVersion: session.version, save });
      expect(put.status).toBe(200);
      expect(put.body.flagged).toBe(true);
      expect((await store.listFlagLogs(id)).map((entry) => entry.reason)).toEqual(['unreadable']);
      const loaded = await request(app).post('/api/session').set('Cookie', cookie);
      expect(loaded.body.save.upgrades).toEqual(save.upgrades);
    },
  );
  it('rejects malformed cosmetic state with the API contract error', async () => {
    const { cookie, session } = await start();
    const response = await request(app)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({
        sessionId: session.sessionId,
        baseVersion: session.version,
        save: { ...session.save, upgrades: { 'cosmetic:meadow': 'invalid' } },
      });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_REQUEST');
  });
}
