// PBI-31: the global leaderboard (GDD §5.1, §6.3), the same HTTP contract against memory and PostgreSQL.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  LEADERBOARD_SIZE,
  newSave,
  playerLevelFromXp,
  type LeaderboardResponse,
  type SaveGame,
} from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { hashDeviceKey, newDeviceKey, type AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

/**
 * XP above anything another test file saves for a permanent account, so the accounts of these tests are the top of the
 * list even though the database is shared; each test takes a band of its own.
 */
const TOP = 5e35;

export function leaderboardContract(store: AccountStore, created: string[]) {
  const time = new Date('2026-11-21T12:00:00Z');
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => time,
    limits: { guest: 1000, perMinute: 10_000 },
  });
  const run = Math.random().toString(36).slice(2, 7);
  let counter = 0;

  /** A permanent account with this much XP; the cookie lets the test call the API as it */
  async function player(xp: number, name?: string) {
    const key = newDeviceKey();
    counter += 1;
    const username = name ?? `P${run}${counter}`;
    const account = await store.createPasswordAccount(
      hashDeviceKey(key),
      {
        email: `${username.toLowerCase()}@example.com`,
        username,
        usernameKey: username.toLowerCase(),
        passwordHash: 'not-a-real-hash',
      },
      { ...newSave(), xp },
      time,
    );
    if (typeof account === 'string') throw new Error(account);
    created.push(account.id);
    return { id: account.id, username, cookie: `device_key=${key}` };
  }
  async function guest(xp: number) {
    const key = newDeviceKey();
    const account = await store.createGuest(hashDeviceKey(key), { ...newSave(), xp }, time);
    created.push(account.id);
    return { id: account.id, cookie: `device_key=${key}` };
  }
  /** Flags the account the way PBI-30 does: a save that broke a rule */
  async function flag(p: { id: string }) {
    const sessionId = randomUUID();
    const session = await store.startSession(p.id, sessionId, time);
    const written = await store.writeSave(
      p.id,
      sessionId,
      session.version,
      session.save,
      time,
      () => ({
        findings: [{ kind: 'golden-eggs', claimed: 9, allowed: 0 }],
        elapsedSeconds: 15,
      }),
    );
    expect(written).toMatchObject({ flagged: true });
  }
  const board = async (cookie: string) => {
    const res = await request(server).get('/api/leaderboard').set('Cookie', cookie);
    expect(res.status).toBe(200);
    return res.body as LeaderboardResponse;
  };
  const names = (response: LeaderboardResponse) => response.entries.map((e) => e.username);

  describe('global leaderboard (PBI-31, GDD §5.1, §6.3)', () => {
    it('needs a device key', async () => {
      const res = await request(server).get('/api/leaderboard');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('is sorted by total XP, highest first, and shows the player level worked out from the XP', async () => {
      const low = await player(TOP + 1.5e29);
      const high = await player(TOP + 1e30);
      const mid = await player(TOP + 3e29);
      const response = await board(low.cookie);
      const order = names(response).filter((n) => [low, mid, high].some((p) => p.username === n));
      expect(order).toEqual([high.username, mid.username, low.username]);
      const entry = response.entries.find((e) => e.username === high.username)!;
      expect(entry).toEqual({
        rank: expect.any(Number),
        username: high.username,
        level: playerLevelFromXp(TOP + 1e30),
        xp: TOP + 1e30,
      });
    });

    it('has the ranks 1, 2, 3 …, and gives equal XP the same rank', async () => {
      const xp = TOP * 2;
      const [a, b, c] = [await player(xp + 3e30), await player(xp + 1e30), await player(xp + 1e30)];
      const response = await board(a.cookie);
      const ranks = Object.fromEntries(response.entries.map((e) => [e.username, e.rank]));
      expect(ranks[b.username]).toBe(ranks[c.username]);
      expect(ranks[b.username]).toBe(ranks[a.username]! + 1);
      // Positions are 1, 2, 3 … down the list, and a tie does not skip the next rank wrongly
      const sorted = response.entries.map((e) => e.rank);
      expect(sorted).toEqual([...sorted].sort((x, y) => x - y));
      expect(sorted[0]).toBe(1);
    });

    it('shows only the rank, the username, the level and the XP of a player', async () => {
      const p = await player(TOP * 3);
      const response = await board(p.cookie);
      for (const entry of response.entries) {
        expect(Object.keys(entry).sort()).toEqual(['level', 'rank', 'username', 'xp']);
      }
      expect(JSON.stringify(response)).not.toContain('@example.com');
      expect(JSON.stringify(response)).not.toContain(p.id);
    });

    it('does not list guests, however much XP they have, and a guest has no entry of its own', async () => {
      const rich = await guest(TOP * 4);
      const p = await player(TOP * 4 - 1e25);
      const asPlayer = await board(p.cookie);
      expect(asPlayer.entries.every((e) => e.xp !== TOP * 4)).toBe(true);
      const asGuest = await board(rich.cookie);
      expect(asGuest.me).toBeNull();
      // A guest can still look at the list
      expect(names(asGuest)).toContain(p.username);
    });

    it('does not list a flagged account, and its own `me` is null (§6.2)', async () => {
      const cheat = await player(TOP * 5);
      const honest = await player(TOP * 5 - 1e25);
      expect(names(await board(honest.cookie))).toContain(cheat.username);
      await flag(cheat);
      const asHonest = await board(honest.cookie);
      expect(names(asHonest)).not.toContain(cheat.username);
      expect(asHonest.me?.username).toBe(honest.username);
      expect((await board(cheat.cookie)).me).toBeNull();
    });

    it("returns the caller's own entry with its rank, in the list or not", async () => {
      const first = await player(TOP * 6 + 5e30);
      const second = await player(TOP * 6);
      const response = await board(second.cookie);
      expect(response.me).toEqual({
        rank: response.entries.find((e) => e.username === second.username)!.rank,
        username: second.username,
        level: playerLevelFromXp(TOP * 6),
        xp: TOP * 6,
      });
      expect((await board(first.cookie)).me?.rank).toBe(response.me!.rank - 1);
    });

    it('lists the top 100, and still gives the player below it a rank', async () => {
      const base = TOP * 7;
      // 100 players above the one whose rank is asked for
      const above = [];
      for (let i = 0; i < LEADERBOARD_SIZE; i++) above.push(await player(base + (i + 1) * 1e30));
      const below = await player(base);
      const response = await board(below.cookie);
      expect(response.entries).toHaveLength(LEADERBOARD_SIZE);
      expect(names(response)).not.toContain(below.username);
      // Its rank counts every player above it, wherever they are
      expect(response.me).toMatchObject({ username: below.username });
      // A double that went through PostgreSQL may differ in its last digit
      expect(Math.abs(response.me!.xp - base) / base).toBeLessThan(1e-12);
      expect(response.me!.rank).toBe(LEADERBOARD_SIZE + 1);
      // The best player of the list is the one with the most XP
      expect(response.entries[0]).toMatchObject({
        username: above.at(-1)!.username,
        rank: 1,
      });
    });

    it('drops a deleted account from the list', async () => {
      const gone = await player(TOP * 8);
      const stays = await player(TOP * 8 - 1e25);
      expect(names(await board(stays.cookie))).toContain(gone.username);
      await store.deleteAccount(gone.id);
      expect(names(await board(stays.cookie))).not.toContain(gone.username);
    });

    it('follows the save: more XP moves a player up', async () => {
      const a = await player(TOP * 9);
      const b = await player(TOP * 9 - 5e30);
      const before = await board(a.cookie);
      expect(before.me!.rank).toBeLessThan((await board(b.cookie)).me!.rank);
      const sessionId = randomUUID();
      const session = await store.startSession(b.id, sessionId, time);
      const bigger: SaveGame = { ...session.save, xp: TOP * 9 + 5e30 };
      expect(await store.writeSave(b.id, sessionId, session.version, bigger, time)).toMatchObject({
        version: session.version + 1,
      });
      expect((await board(b.cookie)).me!.rank).toBeLessThan((await board(a.cookie)).me!.rank);
    });

    it('says in its headers that nothing may keep it', async () => {
      const p = await player(TOP * 10);
      const res = await request(server).get('/api/leaderboard').set('Cookie', p.cookie);
      expect(res.headers['cache-control']).toBe('no-store');
    });
  });
}
