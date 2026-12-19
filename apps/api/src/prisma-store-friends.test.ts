// What the friends part of prisma-store.ts asks Prisma for (PBI-32), against a fake client. That PostgreSQL itself keeps the
// limits under concurrent requests and the unique keys is tested in friends.int.test.ts; this file checks the order of the
// questions, the lock, and what each answer turns into.
import { MAX_FRIENDS } from '@chicken-farm/shared';
import { describe, expect, it, vi } from 'vitest';
import type { Db } from './db.js';
import { createPrismaStore } from './prisma-store.js';

const ME = 'u1';
const HEN = { id: 'u2', username: 'Hen_2' };
const PLAYER = { ...HEN, xp: 5e6, prestigeCount: 1, maxChickenLevel: 6, achievements: 3 };

function fakeFriendsDb() {
  const tx = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    friendship: {
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      createMany: vi.fn().mockResolvedValue({ count: 2 }),
    },
    friendRequest: {
      findFirst: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      create: vi.fn().mockResolvedValue({ id: 'r1' }),
      delete: vi.fn().mockResolvedValue(undefined),
    },
  };
  const db = {
    $queryRaw: vi.fn().mockResolvedValue([]),
    $transaction: vi.fn((work: (t: typeof tx) => unknown) => work(tx)),
    friendRequest: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    friendship: { deleteMany: vi.fn().mockResolvedValue({ count: 2 }) },
  };
  return { db, tx, store: createPrismaStore(db as unknown as Db) };
}

/** The text of a raw query, made with the tag or with Prisma.sql, and its values */
const textOf = (call: unknown[]) => {
  const [first, ...rest] = call as [
    readonly string[] | { sql: string; values: unknown[] },
    ...unknown[],
  ];
  return Array.isArray(first)
    ? { sql: first.join('?'), values: rest }
    : { sql: (first as { sql: string }).sql, values: (first as { values: unknown[] }).values };
};

describe('the friends of the PostgreSQL account store (PBI-32)', () => {
  describe('a profile', () => {
    it('is read for a saved account only, by the username key', async () => {
      const { db, store } = fakeFriendsDb();
      db.$queryRaw.mockResolvedValueOnce([PLAYER]);
      expect(await store.findPlayer('hen_2')).toEqual(PLAYER);
      const { sql, values } = textOf(db.$queryRaw.mock.calls[0]!);
      expect(sql).toContain('u.guest = false');
      expect(sql).toContain("s.data->>'prestigeCount'");
      expect(values).toContain('hen_2');
    });

    it('is nothing for a name nobody has', async () => {
      const { store } = fakeFriendsDb();
      expect(await store.findPlayer('nobody')).toBeNull();
    });
  });

  it('lists the friends, the requests that came and the requests that went, each by name, in one go', async () => {
    const { db, store } = fakeFriendsDb();
    db.$queryRaw
      .mockResolvedValueOnce([PLAYER])
      .mockResolvedValueOnce([{ id: 'r1', username: 'Hen_3' }])
      .mockResolvedValueOnce([{ id: 'r2', username: 'Hen_4' }]);
    expect(await store.listFriends(ME)).toEqual({
      friends: [PLAYER],
      incoming: [{ id: 'r1', username: 'Hen_3' }],
      outgoing: [{ id: 'r2', username: 'Hen_4' }],
    });
    expect(db.$queryRaw).toHaveBeenCalledTimes(3);
    expect(db.$transaction).not.toHaveBeenCalled();
    const [friends, incoming, outgoing] = db.$queryRaw.mock.calls.map((call) => textOf(call));
    expect(friends!.sql).toContain('f.user_id =');
    // "incoming" reads who asked this player, "outgoing" whom this player asked
    expect(incoming!.sql).toContain('r.to_user_id =');
    expect(outgoing!.sql).toContain('r.from_user_id =');
    for (const query of [friends!, incoming!, outgoing!]) expect(query.values).toEqual([ME]);
  });

  describe('asking a player', () => {
    /** The target is found; the lock on the two players answers nothing */
    const found = (tx: ReturnType<typeof fakeFriendsDb>['tx'], target = HEN) =>
      tx.$queryRaw.mockResolvedValueOnce([target]).mockResolvedValueOnce([]);

    it('says NOT_FOUND for a name nobody has or a guest has, before locking anything', async () => {
      const { tx, store } = fakeFriendsDb();
      expect(await store.sendFriendRequest(ME, 'nobody')).toBe('NOT_FOUND');
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(textOf(tx.$queryRaw.mock.calls[0]!).sql).toContain('guest = false');
    });

    it('says SELF for the name of the asker, before locking anything', async () => {
      const { tx, store } = fakeFriendsDb();
      tx.$queryRaw.mockResolvedValueOnce([{ id: ME, username: 'Me' }]);
      expect(await store.sendFriendRequest(ME, 'me')).toBe('SELF');
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    });

    it('locks both players in one fixed order and writes the request', async () => {
      const { tx, store } = fakeFriendsDb();
      found(tx);
      expect(await store.sendFriendRequest(ME, 'hen_2')).toEqual({ id: 'r1', username: 'Hen_2' });
      const lock = textOf(tx.$queryRaw.mock.calls[1]!);
      expect(lock.sql).toContain('ORDER BY id FOR UPDATE');
      expect(lock.values).toEqual([ME, HEN.id]);
      expect(tx.friendRequest.create).toHaveBeenCalledWith({
        data: { fromUserId: ME, toUserId: HEN.id },
        select: { id: true },
      });
    });

    it('says ALREADY_FRIENDS, ALREADY_ASKED and THEY_ASKED, and writes nothing', async () => {
      const friends = fakeFriendsDb();
      found(friends.tx);
      friends.tx.friendship.findUnique.mockResolvedValueOnce({ userId: ME, friendId: HEN.id });
      expect(await friends.store.sendFriendRequest(ME, 'hen_2')).toBe('ALREADY_FRIENDS');
      expect(friends.tx.friendship.findUnique).toHaveBeenCalledWith({
        where: { userId_friendId: { userId: ME, friendId: HEN.id } },
      });

      const asked = fakeFriendsDb();
      found(asked.tx);
      asked.tx.friendRequest.findFirst.mockResolvedValueOnce({ id: 'r9' });
      expect(await asked.store.sendFriendRequest(ME, 'hen_2')).toBe('ALREADY_ASKED');
      expect(asked.tx.friendRequest.findFirst).toHaveBeenCalledWith({
        where: { fromUserId: ME, toUserId: HEN.id },
      });

      const theyAsked = fakeFriendsDb();
      found(theyAsked.tx);
      theyAsked.tx.friendRequest.findFirst
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'r9' });
      expect(await theyAsked.store.sendFriendRequest(ME, 'hen_2')).toBe('THEY_ASKED');
      expect(theyAsked.tx.friendRequest.findFirst).toHaveBeenLastCalledWith({
        where: { fromUserId: HEN.id, toUserId: ME },
      });

      for (const { tx } of [friends, asked, theyAsked]) {
        expect(tx.friendRequest.create).not.toHaveBeenCalled();
      }
    });

    it.each([
      ['the asker has', [MAX_FRIENDS, 0, 0]],
      ['the asked has', [0, MAX_FRIENDS, 0]],
      ['the asker has open requests: the limit of', [0, 0, MAX_FRIENDS]],
    ])('says FRIEND_LIMIT when %s %#', async (_who, [mine, theirs, open]) => {
      const { tx, store } = fakeFriendsDb();
      found(tx);
      tx.friendship.count.mockResolvedValueOnce(mine!).mockResolvedValueOnce(theirs!);
      tx.friendRequest.count.mockResolvedValueOnce(open!);
      expect(await store.sendFriendRequest(ME, 'hen_2')).toBe('FRIEND_LIMIT');
      expect(tx.friendship.count).toHaveBeenNthCalledWith(1, { where: { userId: ME } });
      expect(tx.friendship.count).toHaveBeenNthCalledWith(2, { where: { userId: HEN.id } });
      expect(tx.friendRequest.count).toHaveBeenCalledWith({ where: { fromUserId: ME } });
      expect(tx.friendRequest.create).not.toHaveBeenCalled();
    });

    it('lets the 100th friend and the 100th open request through', async () => {
      const { tx, store } = fakeFriendsDb();
      found(tx);
      tx.friendship.count.mockResolvedValue(MAX_FRIENDS - 1);
      tx.friendRequest.count.mockResolvedValue(MAX_FRIENDS - 1);
      expect(await store.sendFriendRequest(ME, 'hen_2')).toEqual({ id: 'r1', username: 'Hen_2' });
    });
  });

  describe('accepting a request', () => {
    const request = { id: 'r1', fromUserId: HEN.id, toUserId: ME };

    it('says NOT_FOUND for a request that is not addressed to this player, before locking anything', async () => {
      const { tx, store } = fakeFriendsDb();
      expect(await store.acceptFriendRequest(ME, 'r1')).toBe('NOT_FOUND');
      expect(tx.friendRequest.findFirst).toHaveBeenCalledWith({
        where: { id: 'r1', toUserId: ME },
      });
      expect(tx.$queryRaw).not.toHaveBeenCalled();
    });

    it('says NOT_FOUND when another accept of the same request won while this one waited for the lock', async () => {
      const { tx, store } = fakeFriendsDb();
      tx.friendRequest.findFirst.mockResolvedValueOnce(request).mockResolvedValueOnce(null);
      expect(await store.acceptFriendRequest(ME, 'r1')).toBe('NOT_FOUND');
      expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
      expect(tx.friendship.createMany).not.toHaveBeenCalled();
    });

    it.each([
      ['this player', [MAX_FRIENDS, 0]],
      ['the asker', [0, MAX_FRIENDS]],
    ])(
      'says FRIEND_LIMIT when %s has 100 friends, and keeps the request',
      async (_who, [mine, theirs]) => {
        const { tx, store } = fakeFriendsDb();
        tx.friendRequest.findFirst.mockResolvedValue(request);
        tx.friendship.count.mockResolvedValueOnce(mine!).mockResolvedValueOnce(theirs!);
        expect(await store.acceptFriendRequest(ME, 'r1')).toBe('FRIEND_LIMIT');
        expect(tx.friendship.createMany).not.toHaveBeenCalled();
        expect(tx.friendRequest.delete).not.toHaveBeenCalled();
      },
    );

    it('locks both players, makes the two rows of the friendship, deletes the request and answers the asker', async () => {
      const { tx, store } = fakeFriendsDb();
      tx.friendRequest.findFirst.mockResolvedValue(request);
      tx.$queryRaw.mockResolvedValueOnce([]).mockResolvedValueOnce([PLAYER]);
      expect(await store.acceptFriendRequest(ME, 'r1')).toEqual(PLAYER);
      const lock = textOf(tx.$queryRaw.mock.calls[0]!);
      expect(lock.sql).toContain('ORDER BY id FOR UPDATE');
      expect(lock.values).toEqual([ME, HEN.id]);
      expect(tx.friendship.createMany).toHaveBeenCalledWith({
        data: [
          { userId: ME, friendId: HEN.id },
          { userId: HEN.id, friendId: ME },
        ],
      });
      expect(tx.friendRequest.delete).toHaveBeenCalledWith({ where: { id: 'r1' } });
      expect(textOf(tx.$queryRaw.mock.calls[1]!).values).toEqual([HEN.id]);
    });
  });

  it('declines only a request addressed to this player, and says whether there was one', async () => {
    const { db, store } = fakeFriendsDb();
    expect(await store.declineFriendRequest(ME, 'r1')).toBe(true);
    expect(db.friendRequest.deleteMany).toHaveBeenCalledWith({ where: { id: 'r1', toUserId: ME } });
    db.friendRequest.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await store.declineFriendRequest(ME, 'r1')).toBe(false);
  });

  it('removes both rows of a friendship, and says whether there was one', async () => {
    const { db, store } = fakeFriendsDb();
    expect(await store.removeFriend(ME, HEN.id)).toBe(true);
    expect(db.friendship.deleteMany).toHaveBeenCalledWith({
      where: {
        OR: [
          { userId: ME, friendId: HEN.id },
          { userId: HEN.id, friendId: ME },
        ],
      },
    });
    db.friendship.deleteMany.mockResolvedValueOnce({ count: 0 });
    expect(await store.removeFriend(ME, HEN.id)).toBe(false);
  });

  it('asks the database once for the friends leaderboard: the player and the friends, without guests and flagged accounts', async () => {
    const { db, tx, store } = fakeFriendsDb();
    const rows = [{ id: ME, username: 'Me', xp: 9, rank: 1, position: 1 }];
    db.$queryRaw.mockResolvedValueOnce(rows);
    expect(await store.friendsLeaderboard(ME)).toEqual(rows);
    expect(db.$queryRaw).toHaveBeenCalledTimes(1);
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    const { sql, values } = textOf(db.$queryRaw.mock.calls[0]!);
    expect(sql).toContain('FROM friendships WHERE user_id =');
    expect(sql).toContain('RANK() OVER (ORDER BY s.xp DESC)');
    expect(sql).toContain('u.guest = false');
    expect(sql).toContain('u.flagged_at IS NULL');
    expect(values).toEqual([ME, ME]);
  });
});
