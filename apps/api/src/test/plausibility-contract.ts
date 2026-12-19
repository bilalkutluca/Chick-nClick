// PBI-30: the plausibility check of PUT /api/save and the flag, the same HTTP contract against memory and PostgreSQL.
import request from 'supertest';
import { maxXpGain, newSave, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { hashDeviceKey, type AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

/** A claim no other test makes, so its row of the flag log can be found and removed again */
export const MARKER_POINTS = 987_654;

export function plausibilityContract(store: AccountStore, created: string[]) {
  let time = Date.parse('2026-11-21T12:00:00Z');
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => new Date(time),
    limits: { guest: 100, perMinute: 120 },
  });

  type Player = {
    cookie: string;
    id: string;
    sessionId: string;
    version: number;
    save: SaveGame;
  };
  async function player(): Promise<Player> {
    const res = await request(server).post('/api/auth/guest');
    expect(res.status).toBe(201);
    created.push(res.body.user.id);
    const cookie = ([] as string[]).concat(res.headers['set-cookie'] ?? [])[0]!.split(';')[0]!;
    const session = await request(server).post('/api/session').set('Cookie', cookie);
    expect(session.status).toBe(200);
    return { cookie, id: res.body.user.id, ...session.body };
  }
  /** Sends a save `afterSeconds` after the last one and keeps the version for the next */
  async function send(p: Player, change: Partial<SaveGame>, afterSeconds = 15) {
    time += afterSeconds * 1000;
    const res = await request(server)
      .put('/api/save')
      .set('Cookie', p.cookie)
      .send({ sessionId: p.sessionId, baseVersion: p.version, save: { ...p.save, ...change } });
    expect(res.status).toBe(200);
    p.version = res.body.version;
    p.save = { ...p.save, ...change };
    return res.body as { version: number; savedAt: number; flagged: boolean };
  }
  const account = async (p: Player) =>
    (await store.findByDeviceKey(hashDeviceKey(p.cookie.split('=')[1]!)))!;
  /** The player has progress saved, so the next saves are compared with it */
  const withProgress = async () => {
    const p = await player();
    expect((await send(p, { xp: 100, eggs: 50 })).flagged).toBe(false);
    return p;
  };

  describe('plausibility checks and flags (PBI-30, GDD §6.2-3, §6.2-4)', () => {
    it('does not flag an honest save, and writes nothing to the flag log', async () => {
      const p = await withProgress();
      expect((await send(p, { xp: 130, eggs: 80 })).flagged).toBe(false);
      expect((await account(p)).flaggedAt).toBeNull();
      expect(await store.listFlagLogs(p.id)).toEqual([]);
    });

    it('accepts a save above the limit, flags the account and logs it with the numbers', async () => {
      const p = await withProgress();
      const cheated = { xp: 5_000_000, eggs: 5_000_000 };
      const body = await send(p, cheated);
      expect(body.flagged).toBe(true);

      // The save is kept: a formula bug must not wipe an honest player's progress (§6.2)
      const loaded = await request(server).post('/api/session').set('Cookie', p.cookie);
      expect(loaded.body).toMatchObject({ save: { xp: 5_000_000 }, flagged: true });

      const allowed = maxXpGain({ ...newSave(), xp: 100 }, { ...newSave(), xp: 5_000_000 }, 15);
      const logs = await store.listFlagLogs(p.id);
      expect(logs).toEqual([
        {
          userId: p.id,
          saveVersion: body.version,
          reason: 'egg-growth',
          details: { claimed: 4_999_900, allowed: expect.closeTo(allowed, 3), elapsedSeconds: 15 },
          createdAt: new Date(time),
        },
      ]);
      expect((await account(p)).flaggedAt).toEqual(new Date(time));
    });

    // The app reads only its own clock (`now`): a server that took the time from the client would fail here on timing
    it('measures the time with the server clock: two saves in the same second get the grace, not an hour', async () => {
      const p = await withProgress();
      // Allowed for a new game: 2 × 448.8 eggs a second × (0 + 10 s grace) = 8,976
      expect((await send(p, { xp: 100 + 8_000 }, 0)).flagged).toBe(false);
      expect((await send(p, { xp: 100 + 8_000 + 9_500 }, 0)).flagged).toBe(true);
    });

    it('keeps the flag once it is set: later honest saves stay flagged and add no rows', async () => {
      const p = await withProgress();
      await send(p, { xp: 9_000_000 });
      const flaggedAt = (await account(p)).flaggedAt;
      const rows = (await store.listFlagLogs(p.id)).length;
      expect((await send(p, { xp: 9_000_050 })).flagged).toBe(true);
      expect((await account(p)).flaggedAt).toEqual(flaggedAt);
      expect(await store.listFlagLogs(p.id)).toHaveLength(rows);
      // A flag of a second cheat is logged, and the time of the first flag does not move
      await send(p, { xp: 90_000_000 });
      expect(await store.listFlagLogs(p.id)).toHaveLength(rows + 1);
      expect((await account(p)).flaggedAt).toEqual(flaggedAt);
    });

    it('does not flag the eggs of a long gap with a prestige in it (local play while the server was away)', async () => {
      const p = await withProgress();
      // A big coop earned 10^9 XP, then a prestige left one Level 1 chicken: both saves have a small T
      expect((await send(p, { xp: 1e9, prestigeCount: 1 }, 3600)).flagged).toBe(false);
    });

    it('logs a golden-egg balance that stays too high once, and again with something new', async () => {
      const p = await withProgress();
      // Far more golden eggs than any level can pay, at every save
      await send(p, { goldenEggs: 1e9 });
      await send(p, { goldenEggs: 1e9 });
      await send(p, { goldenEggs: 1e9 + 1 });
      expect((await store.listFlagLogs(p.id)).map((row) => row.reason)).toEqual(['golden-eggs']);
      // A cheat of eggs is new: it is logged with the balance, so the row set shows the whole state
      await send(p, { xp: 90_000_000, goldenEggs: 1e9 });
      const reasons = (await store.listFlagLogs(p.id)).map((row) => row.reason).sort();
      expect(reasons).toEqual(['egg-growth', 'golden-eggs', 'golden-eggs']);
    });

    it('does not log again a wrong balance that cleared and came back: the last logged save had it already', async () => {
      const p = await withProgress();
      await send(p, { goldenEggs: 1e9 });
      await send(p, { goldenEggs: 0 });
      await send(p, { goldenEggs: 1e9 });
      expect((await store.listFlagLogs(p.id)).map((row) => row.reason)).toEqual(['golden-eggs']);
    });

    it('tells the player again when the game is opened', async () => {
      const p = await withProgress();
      await send(p, { xp: 7_000_000 });
      const reopened = await request(server).post('/api/session').set('Cookie', p.cookie);
      expect(reopened.body.flagged).toBe(true);
    });

    it('does not compare the first save with progress: a game played before the account is sent once', async () => {
      const p = await player();
      expect((await send(p, { xp: 5_000_000, eggs: 1e6 })).flagged).toBe(false);
      // ...the next one is compared with it
      expect((await send(p, { xp: 5_000_000 + 50_000_000 })).flagged).toBe(true);
    });

    it('does not flag a lower XP: "Start over" begins a new game', async () => {
      const p = await withProgress();
      await send(p, { xp: 90_000 }, 3600);
      expect((await send(p, { ...newSave() })).flagged).toBe(false);
      expect((await send(p, { xp: 40 })).flagged).toBe(false);
    });

    it('flags golden eggs above what the levels and upgrades allow', async () => {
      const p = await withProgress();
      const body = await send(p, { goldenEggs: 5 });
      expect(body.flagged).toBe(true);
      expect(await store.listFlagLogs(p.id)).toEqual([
        expect.objectContaining({
          reason: 'golden-eggs',
          details: expect.objectContaining({ claimed: 5, allowed: 0 }),
        }),
      ]);
    });

    it('accepts the golden eggs of the levels reached, and of spending them on upgrades', async () => {
      const p = await withProgress();
      // Level 2 at 1,000 XP pays 2; level 3 at 4,000 pays 4 more; a combo cap tier 2 costs 6
      expect((await send(p, { xp: 1_000, goldenEggs: 2 })).flagged).toBe(false);
      expect((await send(p, { xp: 4_000, goldenEggs: 0, upgrades: { comboCap: 2 } })).flagged).toBe(
        false,
      );
    });

    it('flags prestige points above what the XP gives, and logs every broken rule', async () => {
      const p = await withProgress();
      const body = await send(p, { prestigePointsTaken: MARKER_POINTS, goldenEggs: 3 });
      expect(body.flagged).toBe(true);
      const logs = await store.listFlagLogs(p.id);
      expect(logs.map((row) => row.reason).sort()).toEqual(['golden-eggs', 'prestige-points']);
      expect(logs.find((row) => row.reason === 'prestige-points')?.details).toMatchObject({
        claimed: MARKER_POINTS,
        allowed: 0,
      });
    });

    it('accepts the achievements a save backs with its golden eggs, and flags one it cannot back (§6.3)', async () => {
      const p = await withProgress();
      // First Cluck (1 merge) pays 2, Double Yolk is a one-off event the server trusts and pays 2
      const honest = { merges: 1, achievements: ['first-cluck', 'double-yolk'], goldenEggs: 4 };
      expect((await send(p, honest)).flagged).toBe(false);
      // Endless Coop needs 10 prestiges, which the save does not have
      const body = await send(p, { achievements: [...honest.achievements, 'endless-coop'] });
      expect(body.flagged).toBe(true);
      expect(await store.listFlagLogs(p.id)).toEqual([
        expect.objectContaining({
          reason: 'achievements',
          details: expect.objectContaining({ claimed: 2, allowed: 1 }),
        }),
      ]);
    });

    it('leaves a flag log row without its account when the account is deleted (§6.5)', async () => {
      const p = await withProgress();
      await send(p, { prestigePointsTaken: MARKER_POINTS });
      await store.deleteAccount(p.id);
      expect(await store.listFlagLogs(p.id)).toEqual([]);
      const orphans = await store.listFlagLogs(null);
      expect(orphans).toContainEqual(
        expect.objectContaining({
          userId: null,
          reason: 'prestige-points',
          details: expect.objectContaining({ claimed: MARKER_POINTS }),
        }),
      );
    });

    it('does not flag a save that is rejected: a stale version is not judged', async () => {
      const p = await withProgress();
      const stale = await request(server)
        .put('/api/save')
        .set('Cookie', p.cookie)
        .send({
          sessionId: p.sessionId,
          baseVersion: p.version - 1,
          save: { ...p.save, xp: 9_000_000 },
        });
      expect(stale.status).toBe(409);
      expect((await account(p)).flaggedAt).toBeNull();
      expect(await store.listFlagLogs(p.id)).toEqual([]);
    });
  });
}
