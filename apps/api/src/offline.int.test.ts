// PBI-29 against a real PostgreSQL with the migrations applied: POST /api/session adds the offline earnings
// measured from the stored saved_at on the server clock, stores them once and returns the summary (docs/api.md;
// GDD §5.2). The server clock is a fake the tests move forward.
import request from 'supertest';
import { newSave, type SaveGame } from '@chicken-farm/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { createPrismaStore } from './prisma-store.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('The integration tests need DATABASE_URL (see .env.example)');
const db = createDb(url);
const store = createPrismaStore(db);
const created: string[] = [];

afterAll(async () => {
  await db.user.deleteMany({ where: { id: { in: created } } });
  await db.$disconnect();
});

const HOUR = 60 * 60 * 1000;
/** One Level 1 chicken (T = 1) and one Level 1 auto-clicker: 0.1 clicks a second, expected click 1.122 */
const PER_HOUR = 3600 * 0.1 * 1.122;

const withClickers = (clickers: number, change: Partial<SaveGame> = {}): SaveGame => ({
  ...newSave(),
  units: { chicken: newSave().units.chicken, clicker: newSave().units.clicker.with(0, clickers) },
  ...change,
});

/** A guest on its own server with a fake clock; its stored save is `save`, written at the start time */
async function playerWith(save: SaveGame) {
  let time = Date.UTC(2026, 10, 20, 8);
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => new Date(time),
    limits: { guest: 1_000, perMinute: 1_000, login: 1_000 },
  });
  const guest = await request(server).post('/api/auth/guest');
  created.push(guest.body.user.id);
  const cookie = ([] as string[])
    .concat(guest.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('device_key='))!
    .split(';')[0]!;
  const first = await request(server).post('/api/session').set('Cookie', cookie);
  const saved = await request(server)
    .put('/api/save')
    .set('Cookie', cookie)
    .send({ sessionId: first.body.sessionId, baseVersion: first.body.version, save });
  expect(saved.status).toBe(200);
  return {
    id: guest.body.user.id as string,
    sessionId: first.body.sessionId as string,
    version: saved.body.version as number,
    advance: (ms: number) => (time += ms),
    time: () => time,
    open: () => request(server).post('/api/session').set('Cookie', cookie),
    put: (body: object) => request(server).put('/api/save').set('Cookie', cookie).send(body),
  };
}

const row = (userId: string) => db.save.findUniqueOrThrow({ where: { userId } });
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Holds the lock on the user row, as a save in progress does, while `during` runs in the same transaction */
async function whileLocked(
  userId: string,
  during: (tx: Parameters<Parameters<typeof db.$transaction>[0]>[0]) => Promise<void>,
) {
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      await during(tx);
    },
    { timeout: 20_000 },
  );
}

/** Sends the request now (Supertest sends on the first then) and tells whether it has answered yet */
function send(test: request.Test) {
  const state = { answered: false };
  const response = test.then((res) => {
    state.answered = true;
    return res;
  });
  return { response, state };
}

describe('AC 1: the server computes the earnings from the stored saved_at', () => {
  it('stores T × (Σ clicker power / interval) × the expected click × time, with saved_at and version moved on', async () => {
    const player = await playerWith(withClickers(2));
    player.advance(HOUR);
    const res = await player.open();
    expect(res.status).toBe(200);
    expect(res.body.offline).toEqual({
      seconds: 3600,
      eggs: expect.closeTo(2 * PER_HOUR, 6),
      goldenEggs: 0,
    });
    const stored = await row(player.id);
    expect((stored.data as unknown as SaveGame).eggs).toBeCloseTo(2 * PER_HOUR, 6);
    expect(stored.xp).toBeCloseTo(2 * PER_HOUR, 6);
    expect(stored.savedAt.getTime()).toBe(player.time());
    expect(stored.version).toBe(player.version + 1);
    expect(res.body).toMatchObject({ version: stored.version, savedAt: player.time() });
  });

  it('measures from saved_at in the database, whatever the device sends', async () => {
    const player = await playerWith(withClickers(1));
    // The last save happened 3 hours before the server's now
    await db.save.update({
      where: { userId: player.id },
      data: { savedAt: new Date(player.time() - 3 * HOUR) },
    });
    const res = await player
      .open()
      .set('Date', 'Fri, 01 Jan 2100 00:00:00 GMT')
      .send({ now: Date.UTC(2100, 0), savedAt: 0 });
    expect(res.body.offline.seconds).toBe(3 * 3600);
  });

  it('pays once when the game is opened twice at the same moment', async () => {
    const player = await playerWith(withClickers(1));
    player.advance(HOUR);
    let a!: ReturnType<typeof send>;
    let b!: ReturnType<typeof send>;
    // Both requests wait for the lock, so they really overlap
    await whileLocked(player.id, async () => {
      a = send(player.open());
      b = send(player.open());
      await sleep(500);
      expect([a.state.answered, b.state.answered]).toEqual([false, false]);
    });
    const [first, second] = await Promise.all([a.response, b.response]);
    const summaries = [first.body.offline, second.body.offline];
    expect(summaries.filter((s) => s === null)).toHaveLength(1);
    expect((await row(player.id)).xp).toBeCloseTo(PER_HOUR, 6);
  });

  it('waits for a save in progress and measures from the saved_at that save writes', async () => {
    const player = await playerWith(withClickers(1));
    player.advance(HOUR);
    let open!: ReturnType<typeof send>;
    await whileLocked(player.id, async (tx) => {
      open = send(player.open());
      await sleep(500);
      expect(open.state.answered).toBe(false);
      // The save in progress stores 7 eggs at the server's now
      await tx.save.update({
        where: { userId: player.id },
        data: {
          savedAt: new Date(player.time()),
          data: { ...withClickers(1), eggs: 7, xp: 7 },
          xp: 7,
        },
      });
    });
    const res = await open.response;
    // Read before the lock, the old saved_at would have paid an hour on top
    expect(res.body.offline).toBeNull();
    expect(res.body.save.eggs).toBe(7);
  });
});

describe('AC 2: limit, upgrades, combo and feeds, XP and level rewards', () => {
  it("uses T with the prestige bonus and the auto-clickers' own critical hit upgrade", async () => {
    const player = await playerWith(
      withClickers(1, {
        units: {
          chicken: newSave().units.chicken.with(1, 2),
          clicker: newSave().units.clicker.with(0, 1),
        },
        prestigePointsTaken: 10,
        upgrades: { clickerCritChance: 5, manualCritChance: 10, comboCap: 5 },
      }),
    );
    player.advance(HOUR);
    const res = await player.open();
    // T = (1 + 2 × 4) × 1.75; critical 10% at 3x, double 2%; the manual and combo upgrades do nothing
    const eggs = 9 * 1.75 * 0.1 * (1 + 0.1 * 2) * 1.02 * 3600;
    expect(res.body.offline.eggs).toBeCloseTo(eggs, 6);
    expect((await row(player.id)).xp).toBeCloseTo(eggs, 6);
  });

  it('stops at 4 hours, at 8 hours with 4 tiers and at 12 hours with the full offline upgrade', async () => {
    const base = await playerWith(withClickers(1));
    base.advance(48 * HOUR);
    expect((await base.open()).body.offline.seconds).toBe(4 * 3600);
    const four = await playerWith(withClickers(1, { upgrades: { offlineLimit: 4 } }));
    four.advance(48 * HOUR);
    expect((await four.open()).body.offline.seconds).toBe(8 * 3600);
    const upgraded = await playerWith(withClickers(1, { upgrades: { offlineLimit: 8 } }));
    upgraded.advance(48 * HOUR);
    const res = await upgraded.open();
    expect(res.body.offline.seconds).toBe(12 * 3600);
    expect((await row(upgraded.id)).xp).toBeCloseTo(12 * PER_HOUR, 6);
  });

  it('ignores an active feed and stores the golden eggs of every level crossed', async () => {
    const player = await playerWith(
      withClickers(25, {
        goldenEggs: 1,
        feed: { active: { id: 'worm', seed: 3, endsAt: Date.UTC(2030, 0) }, cooldownEndsAt: null },
      }),
    );
    player.advance(4 * HOUR);
    const res = await player.open();
    expect(res.body.offline.eggs).toBeCloseTo(25 * 4 * PER_HOUR, 6);
    // 40,392 eggs cross levels 2 to 5: 2 + 4 + 8 + 16
    expect(res.body.offline.goldenEggs).toBe(30);
    const stored = (await row(player.id)).data as unknown as SaveGame;
    expect(stored.goldenEggs).toBe(1 + res.body.offline.goldenEggs);
    expect(stored.feed.active).toEqual({ id: 'worm', seed: 3, endsAt: Date.UTC(2030, 0) });
  });

  it('pays nothing to a coop over capacity and leaves the stored save as it was', async () => {
    const cheat = withClickers(26);
    const player = await playerWith(cheat);
    player.advance(HOUR);
    const res = await player.open();
    expect(res.status).toBe(200);
    expect(res.body.offline).toBeNull();
    expect((await row(player.id)).data).toEqual(cheat);
  });
});

describe('AC 3: loading the save returns the summary', () => {
  it('returns the summary with the stored save, and null on a reload right after', async () => {
    const player = await playerWith(withClickers(1));
    player.advance(2 * HOUR);
    const first = await player.open();
    expect(first.body.save).toEqual((await row(player.id)).data);
    expect(first.body.offline.eggs).toBeCloseTo(2 * PER_HOUR, 6);
    const reload = await player.open();
    expect(reload.body.offline).toBeNull();
    expect(reload.body.save).toEqual(first.body.save);
  });

  it('opens a stored save of an older format without earnings', async () => {
    const player = await playerWith(withClickers(1));
    const old = { ...withClickers(1), schemaVersion: 0 };
    await db.save.update({ where: { userId: player.id }, data: { data: old } });
    player.advance(HOUR);
    const original = console.error;
    console.error = () => {};
    try {
      const res = await player.open();
      expect(res.status).toBe(200);
      expect(res.body.offline).toBeNull();
      expect(res.body.save).toEqual(old);
    } finally {
      console.error = original;
    }
  });
});
