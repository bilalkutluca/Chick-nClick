import request from 'supertest';
import { expect, it } from 'vitest';
import {
  BASE_UPGRADE_IDS,
  UPGRADES,
  upgradeTiersOf,
  upgradesCost,
  levelRewardsBetweenXp,
  type SaveGame,
} from '@chicken-farm/shared';
import { createApp } from '../app.js';
import type { AccountStore } from '../accounts.js';
export function lateUpgradesContract(store: AccountStore, created: string[]) {
  const app = createApp({
    store,
    pingDatabase: async () => {},
    now: () => new Date('2026-12-13T12:00:00Z'),
  });
  const start = async () => {
    const guest = await request(app).post('/api/auth/guest');
    expect(guest.status).toBe(201);
    created.push(guest.body.user.id as string);
    const cookie = ([] as string[]).concat(guest.headers['set-cookie'])[0]!.split(';')[0]!;
    const session = await request(app).post('/api/session').set('Cookie', cookie);
    return {
      userId: guest.body.user.id as string,
      cookie,
      session: session.body as { sessionId: string; version: number; save: SaveGame },
    };
  };
  it('accepts legitimate late spending and round-trips it through a new session without a false flag', async () => {
    const { userId, cookie, session } = await start();
    const upgrades = {
      ...Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
      lateClickerCritMultiplier: 2,
    };
    const xp = 1e24;
    const save = {
      ...session.save,
      xp,
      upgrades,
      goldenEggs: levelRewardsBetweenXp(0, xp) - upgradesCost(upgradeTiersOf(upgrades)),
    };
    const put = await request(app)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId: session.sessionId, baseVersion: session.version, save });
    expect(put.status).toBe(200);
    expect(put.body.flagged).toBe(false);
    expect(await store.listFlagLogs(userId)).toEqual([]);
    const loaded = await request(app).post('/api/session').set('Cookie', cookie);
    expect(loaded.body.flagged).toBe(false);
    expect(loaded.body.save).toEqual(save);
  });
  it.each([
    { lateManualCritMultiplier: 1 },
    {
      ...Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
      lateManualCritMultiplier: UPGRADES.lateManualCritMultiplier.maxTier + 1,
    },
  ])('accepts but flags illegal late ownership/caps without erasing the save', async (upgrades) => {
    const { userId, cookie, session } = await start();
    // Keep every other plausibility rule valid: the prerequisite/cap violation alone must flag this save.
    const xp = 1e24;
    const save = {
      ...session.save,
      xp,
      upgrades,
      goldenEggs: levelRewardsBetweenXp(0, xp) - upgradesCost(upgradeTiersOf(upgrades)),
    };
    const put = await request(app)
      .put('/api/save')
      .set('Cookie', cookie)
      .send({ sessionId: session.sessionId, baseVersion: session.version, save });
    expect(put.status).toBe(200);
    expect(put.body.flagged).toBe(true);
    expect((await store.listFlagLogs(userId)).map((entry) => entry.reason)).toEqual(['unreadable']);
    const loaded = await request(app).post('/api/session').set('Cookie', cookie);
    expect(loaded.status).toBe(200);
    expect(loaded.body.save.upgrades).toEqual(upgrades);
  });
}
