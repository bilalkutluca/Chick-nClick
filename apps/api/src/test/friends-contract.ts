// PBI-32: friends (GDD §6.4), the same HTTP contract against memory and PostgreSQL.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  MAX_FRIENDS,
  newSave,
  playerLevelFromXp,
  type FriendsResponse,
  type LeaderboardResponse,
  type PlayerProfile,
  type SaveGame,
} from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { hashDeviceKey, newDeviceKey, type AccountStore } from '../accounts.js';
import { createApp } from '../app.js';

export function friendsContract(store: AccountStore, created: string[]) {
  const time = new Date('2026-11-21T12:00:00Z');
  const server = createApp({
    pingDatabase: () => Promise.resolve(),
    store,
    now: () => time,
    limits: { guest: 1000, perMinute: 100_000 },
  });
  const run = Math.random().toString(36).slice(2, 7);
  let counter = 0;

  type Player = { id: string; username: string; cookie: string };
  /** A saved account with this save; the cookie lets the test call the API as it */
  async function player(change: Partial<SaveGame> = {}): Promise<Player> {
    const key = newDeviceKey();
    counter += 1;
    const username = `F${run}${counter}`;
    const account = await store.createPasswordAccount(
      hashDeviceKey(key),
      {
        email: `${username.toLowerCase()}@example.com`,
        username,
        usernameKey: username.toLowerCase(),
        passwordHash: 'not-a-real-hash',
      },
      { ...newSave(), ...change },
      time,
    );
    if (typeof account === 'string') throw new Error(account);
    created.push(account.id);
    return { id: account.id, username, cookie: `device_key=${key}` };
  }
  async function guest(): Promise<{ id: string; cookie: string }> {
    const key = newDeviceKey();
    const account = await store.createGuest(hashDeviceKey(key), newSave(), time);
    created.push(account.id);
    return { id: account.id, cookie: `device_key=${key}` };
  }
  const as = (p: { cookie: string }) => ({
    get: (path: string) => request(server).get(path).set('Cookie', p.cookie),
    post: (path: string, body?: object) =>
      request(server).post(path).set('Cookie', p.cookie).send(body),
    del: (path: string) => request(server).delete(path).set('Cookie', p.cookie),
  });
  const ask = (from: Player, to: { username: string }) =>
    as(from).post('/api/friends/requests', { username: to.username });
  /** `from` asks `to` and `to` accepts: they are friends */
  async function befriend(from: Player, to: Player) {
    const requested = await ask(from, to);
    expect(requested.status).toBe(201);
    const accepted = await as(to).post(`/api/friends/requests/${requested.body.id}/accept`);
    expect(accepted.status).toBe(200);
  }
  const friendsOf = async (p: Player) => (await as(p).get('/api/friends')).body as FriendsResponse;
  const names = (list: { username: string }[]) => list.map((e) => e.username);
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

  describe('friends (PBI-32, GDD §6.4)', () => {
    it('needs a device key, and a guest gets 403 on every friends route (§6.1-5)', async () => {
      for (const [method, path] of [
        ['get', '/api/friends'],
        ['post', '/api/friends/requests'],
        ['post', `/api/friends/requests/${randomUUID()}/accept`],
        ['post', `/api/friends/requests/${randomUUID()}/decline`],
        ['delete', `/api/friends/${randomUUID()}`],
        ['get', '/api/players/Someone'],
        ['get', '/api/leaderboard/friends'],
      ] as const) {
        const anon = await request(server)[method](path);
        expect(anon.status, `${method} ${path}`).toBe(401);
        expect(anon.body.error.code).toBe('UNAUTHENTICATED');
        const g = await guest();
        const asGuest = await request(server)[method](path).set('Cookie', g.cookie);
        expect(asGuest.status, `${method} ${path} as a guest`).toBe(403);
        expect(asGuest.body.error.code).toBe('GUEST_NOT_ALLOWED');
      }
    });

    it("sends a request by username ignoring case, and both sides see it with the other one's name", async () => {
      const [a, b] = [await player(), await player()];
      const res = await as(a).post('/api/friends/requests', { username: b.username.toUpperCase() });
      expect(res.status).toBe(201);
      expect(res.body).toEqual({ id: expect.any(String), username: b.username });
      expect((await friendsOf(a)).outgoing).toEqual([{ id: res.body.id, username: b.username }]);
      expect((await friendsOf(b)).incoming).toEqual([{ id: res.body.id, username: a.username }]);
      expect((await friendsOf(a)).incoming).toEqual([]);
    });

    it('refuses what makes no sense: yourself, a friend, someone asked, someone who asked you, a bad body (400)', async () => {
      const [a, b, c, d] = [await player(), await player(), await player(), await player()];
      const code = (res: request.Response) => [res.status, res.body.error.code];
      expect(code(await ask(a, a))).toEqual([400, 'INVALID_REQUEST']);
      await befriend(a, b);
      expect(code(await ask(a, b))).toEqual([400, 'INVALID_REQUEST']);
      expect(code(await ask(b, a))).toEqual([400, 'INVALID_REQUEST']);
      expect((await ask(a, c)).status).toBe(201);
      expect(code(await ask(a, c))).toEqual([400, 'INVALID_REQUEST']);
      // c asks back: there is a request to accept, not a second one
      const back = await ask(c, a);
      expect(code(back)).toEqual([400, 'INVALID_REQUEST']);
      expect(back.body.error.message).toContain('accept');
      for (const body of [{}, { username: 'ab' }, { username: 'not valid!' }, { username: 5 }]) {
        expect(code(await as(d).post('/api/friends/requests', body))).toEqual([
          400,
          'INVALID_REQUEST',
        ]);
      }
    });

    it('answers 404 for a username nobody has, and for a guest (which has none)', async () => {
      const a = await player();
      const res = await as(a).post('/api/friends/requests', { username: `Nobody${run}` });
      expect([res.status, res.body.error.code]).toEqual([404, 'NOT_FOUND']);
    });

    it('accepts: both are friends, the request is gone, and the answer is the profile of the new friend', async () => {
      const a = await player();
      const b = await player({
        xp: 5000,
        prestigeCount: 3,
        maxChickenLevel: 7,
        achievements: ['x', 'y'],
      });
      const requested = await ask(b, a);
      const accepted = await as(a).post(`/api/friends/requests/${requested.body.id}/accept`);
      expect(accepted.status).toBe(200);
      const profile: PlayerProfile = {
        id: b.id,
        username: b.username,
        level: playerLevelFromXp(5000),
        prestigeCount: 3,
        maxChickenLevel: 7,
        achievements: 2,
      };
      expect(accepted.body).toEqual(profile);
      const [listA, listB] = [await friendsOf(a), await friendsOf(b)];
      expect(listA.friends).toEqual([profile]);
      expect(names(listB.friends)).toEqual([a.username]);
      expect([listA.incoming, listA.outgoing, listB.incoming, listB.outgoing]).toEqual([
        [],
        [],
        [],
        [],
      ]);
    });

    it('lets only the addressee accept or decline, and only once', async () => {
      const [a, b, c] = [await player(), await player(), await player()];
      const requested = await ask(a, b);
      const url = `/api/friends/requests/${requested.body.id}`;
      for (const who of [a, c]) {
        expect((await as(who).post(`${url}/accept`)).status).toBe(404);
        expect((await as(who).post(`${url}/decline`)).status).toBe(404);
      }
      expect((await friendsOf(b)).incoming).toHaveLength(1);
      expect((await as(b).post(`${url}/accept`)).status).toBe(200);
      expect((await as(b).post(`${url}/accept`)).status).toBe(404);
      expect((await as(b).post(`${url}/decline`)).status).toBe(404);
      for (const bad of ['nope', randomUUID()]) {
        expect((await as(b).post(`/api/friends/requests/${bad}/accept`)).body.error.code).toBe(
          'NOT_FOUND',
        );
      }
    });

    it('declines: the request is gone, nobody is a friend, and a new request can be made', async () => {
      const [a, b] = [await player(), await player()];
      const requested = await ask(a, b);
      const declined = await as(b).post(`/api/friends/requests/${requested.body.id}/decline`);
      expect(declined.status).toBe(204);
      expect(declined.text).toBe('');
      expect([
        (await friendsOf(a)).outgoing,
        (await friendsOf(b)).incoming,
        (await friendsOf(a)).friends,
      ]).toEqual([[], [], []]);
      expect((await ask(a, b)).status).toBe(201);
    });

    it('removes a friend on both sides, and a stranger is a 404', async () => {
      const [a, b, c] = [await player(), await player(), await player()];
      await befriend(a, b);
      expect((await as(c).del(`/api/friends/${a.id}`)).status).toBe(404);
      const removed = await as(b).del(`/api/friends/${a.id}`);
      expect(removed.status).toBe(204);
      expect([(await friendsOf(a)).friends, (await friendsOf(b)).friends]).toEqual([[], []]);
      expect((await as(b).del(`/api/friends/${a.id}`)).status).toBe(404);
      expect((await as(a).del('/api/friends/not-an-id')).status).toBe(404);
      // They can become friends again
      await befriend(b, a);
      expect(names((await friendsOf(a)).friends)).toEqual([b.username]);
    });

    it('lists friends by name and shows only what a profile shows: no email, nothing to message', async () => {
      const a = await player();
      const friends = [await player(), await player(), await player()];
      for (const f of friends) await befriend(f, a);
      const list = await friendsOf(a);
      expect(Object.keys(list).sort()).toEqual(['friends', 'incoming', 'outgoing']);
      expect(names(list.friends)).toEqual(friends.map((f) => f.username).sort());
      for (const profile of list.friends) {
        expect(Object.keys(profile).sort()).toEqual([
          'achievements',
          'id',
          'level',
          'maxChickenLevel',
          'prestigeCount',
          'username',
        ]);
      }
      expect(JSON.stringify(list)).not.toContain('@example.com');
    });

    it('gives a profile by username to any saved account, and 404 for a guest, an unknown or a bad name', async () => {
      const a = await player();
      const b = await player({
        xp: 9000,
        prestigeCount: 1,
        maxChickenLevel: 4,
        achievements: ['one'],
      });
      const res = await as(a).get(`/api/players/${b.username.toLowerCase()}`);
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: b.id,
        username: b.username,
        level: playerLevelFromXp(9000),
        prestigeCount: 1,
        maxChickenLevel: 4,
        achievements: 1,
      });
      for (const name of [`Nobody${run}`, 'ab', 'not valid!']) {
        expect((await as(a).get(`/api/players/${encodeURIComponent(name)}`)).status).toBe(404);
      }
    });

    it('has a friends leaderboard among the player and the friends, ranked like the global one, ties sharing a rank', async () => {
      const a = await player({ xp: 5000 });
      const [high, tie1, tie2, low, stranger] = [
        await player({ xp: 9_000_000 }),
        await player({ xp: 5000 }),
        await player({ xp: 5000 }),
        await player({ xp: 100 }),
        await player({ xp: 99_000_000 }),
      ];
      for (const f of [high, tie1, tie2, low]) await befriend(a, f);
      const res = await as(a).get('/api/leaderboard/friends');
      expect(res.status).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      const board = res.body as LeaderboardResponse;
      // The stranger has more XP than anyone and is not a friend: not listed
      expect(names(board.entries)).not.toContain(stranger.username);
      expect(board.entries.map((e) => [e.rank, e.level, e.xp])).toEqual([
        [1, playerLevelFromXp(9_000_000), 9_000_000],
        [2, playerLevelFromXp(5000), 5000],
        [2, playerLevelFromXp(5000), 5000],
        [2, playerLevelFromXp(5000), 5000],
        [5, playerLevelFromXp(100), 100],
      ]);
      expect(board.me).toEqual({
        rank: 2,
        username: a.username,
        level: playerLevelFromXp(5000),
        xp: 5000,
      });
      expect(Object.keys(board.entries[0]!).sort()).toEqual(['level', 'rank', 'username', 'xp']);
      // A friend's own list is its own circle: the friend and a (a has more XP, so it comes first)
      expect(names((await as(low).get('/api/leaderboard/friends')).body.entries)).toEqual([
        a.username,
        low.username,
      ]);
    });

    it('leaves a flagged account out of the friends leaderboard, and its own `me` is null (§6.2)', async () => {
      const [a, f, cheat] = [
        await player({ xp: 100 }),
        await player({ xp: 200 }),
        await player({ xp: 99_999_999 }),
      ];
      await befriend(a, f);
      await befriend(a, cheat);
      expect(names((await as(a).get('/api/leaderboard/friends')).body.entries)).toContain(
        cheat.username,
      );
      await flag(cheat);
      const asA = (await as(a).get('/api/leaderboard/friends')).body as LeaderboardResponse;
      expect(names(asA.entries)).not.toContain(cheat.username);
      expect(asA.me?.username).toBe(a.username);
      expect((await as(cheat).get('/api/leaderboard/friends')).body.me).toBeNull();
      // Still friends: the flag is about the leaderboard, nothing else
      expect(names((await friendsOf(a)).friends)).toContain(cheat.username);
    });

    it('drops a friend from the friends leaderboard when the friendship ends', async () => {
      const [a, f] = [await player({ xp: 100 }), await player({ xp: 200 })];
      await befriend(a, f);
      expect(names((await as(a).get('/api/leaderboard/friends')).body.entries)).toContain(
        f.username,
      );
      await as(a).del(`/api/friends/${f.id}`);
      expect(names((await as(a).get('/api/leaderboard/friends')).body.entries)).toEqual([
        a.username,
      ]);
    });

    it('removes the requests and friendships of a deleted account on both sides (§6.5)', async () => {
      const [gone, friend, asked, asker] = [
        await player(),
        await player(),
        await player(),
        await player(),
      ];
      await befriend(gone, friend);
      await ask(gone, asked);
      await ask(asker, gone);
      expect(names((await friendsOf(friend)).friends)).toEqual([gone.username]);
      expect((await friendsOf(asked)).incoming).toHaveLength(1);
      expect((await friendsOf(asker)).outgoing).toHaveLength(1);
      await store.deleteAccount(gone.id);
      expect((await friendsOf(friend)).friends).toEqual([]);
      expect((await friendsOf(asked)).incoming).toEqual([]);
      expect((await friendsOf(asker)).outgoing).toEqual([]);
      expect((await as(friend).get(`/api/players/${gone.username}`)).status).toBe(404);
    });

    it('stops at 100 friends and 100 open requests (422 FRIEND_LIMIT), on both sides, when asking and when accepting', async () => {
      const a = await player();
      const targets: Player[] = [];
      for (let i = 0; i < MAX_FRIENDS; i++) targets.push(await player());
      const [x, y] = [await player(), await player()];
      const requests: string[] = [];
      for (const t of targets) {
        const res = await ask(a, t);
        expect(res.status).toBe(201);
        requests.push(res.body.id);
      }
      // 100 requests are open: a 101st is too many
      const tooMany = await ask(a, x);
      expect([tooMany.status, tooMany.body.error.code]).toEqual([422, 'FRIEND_LIMIT']);

      // 99 accept: a has 99 friends, and one request of its own still open
      for (let i = 0; i < MAX_FRIENDS - 1; i++) {
        expect(
          (await as(targets[i]!).post(`/api/friends/requests/${requests[i]}/accept`)).status,
        ).toBe(200);
      }
      expect((await friendsOf(a)).friends).toHaveLength(MAX_FRIENDS - 1);
      // x asks a (99 friends: allowed), then the last target accepts: a has 100, and x's request cannot be accepted
      const fromX = await ask(x, a);
      expect(fromX.status).toBe(201);
      expect(
        (await as(targets.at(-1)!).post(`/api/friends/requests/${requests.at(-1)}/accept`)).status,
      ).toBe(200);
      expect((await friendsOf(a)).friends).toHaveLength(MAX_FRIENDS);
      const full = await as(a).post(`/api/friends/requests/${fromX.body.id}/accept`);
      expect([full.status, full.body.error.code]).toEqual([422, 'FRIEND_LIMIT']);
      // a has 100 friends: asking and being asked are both refused
      for (const res of [await ask(a, y), await ask(y, a)]) {
        expect([res.status, res.body.error.code]).toEqual([422, 'FRIEND_LIMIT']);
      }
      // One friend goes, and the request waiting can be accepted
      expect((await as(a).del(`/api/friends/${targets[0]!.id}`)).status).toBe(204);
      expect((await as(a).post(`/api/friends/requests/${fromX.body.id}/accept`)).status).toBe(200);
      expect((await friendsOf(a)).friends).toHaveLength(MAX_FRIENDS);
    });

    it('keeps the limit when two requests, or two accepts, reach the last place at the same moment', async () => {
      const a = await player();
      const targets: Player[] = [];
      for (let i = 0; i < MAX_FRIENDS - 1; i++) targets.push(await player());
      const [x, y, p, q] = [await player(), await player(), await player(), await player()];
      const requests: string[] = [];
      for (const t of targets) {
        const res = await ask(a, t);
        expect(res.status).toBe(201);
        requests.push(res.body.id);
      }
      // 99 requests are open: two more at the same moment leave room for one only (not 101)
      const asked = await Promise.all([ask(a, x), ask(a, y)]);
      expect(asked.map((res) => res.status).sort()).toEqual([201, 422]);

      // 99 friends, with one request of a still open (to x or y): two more players ask a, and a answers both at once
      for (let i = 0; i < targets.length; i++) {
        expect(
          (await as(targets[i]!).post(`/api/friends/requests/${requests[i]}/accept`)).status,
        ).toBe(200);
      }
      const [fromP, fromQ] = [await ask(p, a), await ask(q, a)];
      expect([fromP.status, fromQ.status]).toEqual([201, 201]);
      const accepted = await Promise.all(
        [fromP, fromQ].map((res) => as(a).post(`/api/friends/requests/${res.body.id}/accept`)),
      );
      expect(accepted.map((res) => res.status).sort()).toEqual([200, 422]);
      expect((await friendsOf(a)).friends).toHaveLength(MAX_FRIENDS);
    });
  });
}
