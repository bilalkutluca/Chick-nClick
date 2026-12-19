// PBI-29 against the memory store: POST /api/session adds the offline earnings measured on the server clock and
// returns the "While you were away" summary (docs/api.md; GDD §5.2).
import request from 'supertest';
import { newSave, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { createMemoryStore } from './memory-store.js';
import { settleOffline } from './offline.js';

const HOUR = 60 * 60 * 1000;
/** One Level 1 chicken (T = 1) and one Level 1 auto-clicker: 0.1 clicks a second, expected click 1.122 */
const PER_HOUR = 3600 * 0.1 * 1.122;

function clock() {
  let time = Date.UTC(2026, 10, 20, 12);
  return { now: () => new Date(time), advance: (ms: number) => (time += ms) };
}

function cookieOf(res: request.Response): string {
  const cookie = ([] as string[])
    .concat(res.headers['set-cookie'] ?? [])
    .find((c) => c.startsWith('device_key='));
  return cookie!.split(';')[0]!;
}

/** A guest whose stored save is `save`, written at the current server time */
async function playerWith(save: SaveGame) {
  const time = clock();
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    now: time.now,
    store: createMemoryStore(),
  });
  const cookie = cookieOf(await request(server).post('/api/auth/guest'));
  const first = await request(server).post('/api/session').set('Cookie', cookie);
  const saved = await request(server)
    .put('/api/save')
    .set('Cookie', cookie)
    .send({ sessionId: first.body.sessionId, baseVersion: first.body.version, save });
  expect(saved.status).toBe(200);
  const open = () => request(server).post('/api/session').set('Cookie', cookie);
  return { ...time, open };
}

const withClicker = (change: Partial<SaveGame> = {}): SaveGame => ({
  ...newSave(),
  units: { chicken: newSave().units.chicken, clicker: newSave().units.clicker.with(0, 1) },
  ...change,
});

describe('offline earnings when the game is opened (PBI-29, §5.2)', () => {
  it('adds the eggs of the time since the last save and returns the summary', async () => {
    const player = await playerWith(withClicker());
    player.advance(HOUR);
    const res = await player.open();
    expect(res.status).toBe(200);
    expect(res.body.offline).toEqual({
      seconds: 3600,
      eggs: expect.closeTo(PER_HOUR, 6),
      goldenEggs: 0,
    });
    expect(res.body.save.eggs).toBeCloseTo(PER_HOUR, 6);
    expect(res.body.save.xp).toBeCloseTo(PER_HOUR, 6);
  });

  it('pays the earnings exactly once: opening again right away measures from the new saved_at', async () => {
    const player = await playerWith(withClicker());
    player.advance(HOUR);
    const first = await player.open();
    const again = await player.open();
    expect(again.body.offline).toBeNull();
    expect(again.body.save.eggs).toBe(first.body.save.eggs);
    expect(again.body.version).toBe(first.body.version + 1);
  });

  it('stops at 4 hours, and at 12 hours with the full offline upgrade', async () => {
    const base = await playerWith(withClicker());
    base.advance(30 * HOUR);
    expect((await base.open()).body.offline.seconds).toBe(4 * 3600);
    const upgraded = await playerWith(withClicker({ upgrades: { offlineLimit: 8 } }));
    upgraded.advance(30 * HOUR);
    const res = await upgraded.open();
    expect(res.body.offline.seconds).toBe(12 * 3600);
    expect(res.body.offline.eggs).toBeCloseTo(12 * PER_HOUR, 6);
  });

  it('ignores an active feed and pays level rewards in golden eggs', async () => {
    const player = await playerWith(
      withClicker({
        units: { chicken: newSave().units.chicken, clicker: newSave().units.clicker.with(0, 25) },
        feed: { active: { id: 'worm', seed: 3, endsAt: Date.UTC(2030, 0) }, cooldownEndsAt: null },
      }),
    );
    player.advance(4 * HOUR);
    const res = await player.open();
    expect(res.body.offline.eggs).toBeCloseTo(25 * 4 * PER_HOUR, 6);
    expect(res.body.offline.goldenEggs).toBeGreaterThan(0);
    expect(res.body.save.goldenEggs).toBe(res.body.offline.goldenEggs);
  });

  it('answers 401 without a device key', async () => {
    const server = createApp({ pingDatabase: () => Promise.resolve(), store: createMemoryStore() });
    const res = await request(server).post('/api/session');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('gives nothing without an auto-clicker', async () => {
    const player = await playerWith(newSave());
    player.advance(HOUR);
    const res = await player.open();
    expect(res.body.offline).toBeNull();
    expect(res.body.save).toEqual(newSave());
  });

  it('uses only server times: the clock of the device is never read', async () => {
    const player = await playerWith(withClicker());
    player.advance(HOUR);
    // A device clock far in the future, sent the only ways a client could, changes nothing
    const res = await player
      .open()
      .set('Date', 'Fri, 01 Jan 2100 00:00:00 GMT')
      .send({ now: Date.UTC(2100, 0), savedAt: 0 });
    expect(res.body.offline.seconds).toBe(3600);
  });
});

describe('settleOffline', () => {
  it('leaves a stored save of an older format as it is', () => {
    const old = { ...newSave(), schemaVersion: 0 } as unknown as SaveGame;
    const result = settleOffline({ version: 1, savedAt: new Date(0), save: old }, new Date(HOUR));
    expect(result).toEqual({ save: old, summary: null });
  });
});
