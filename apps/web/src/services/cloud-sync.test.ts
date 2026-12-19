import { describe, expect, it, vi } from 'vitest';
import { newSave, type SaveGame, type SessionResponse } from '@chicken-farm/shared';
import {
  fakeApi as fakeServer,
  ok,
  refused,
  session as baseSession,
  unreachable,
} from '../test/cloud-fakes';
import type { ApiResult, CloudApi } from './cloud-api';
import { CloudSync, chooseSave, retryDelayMs } from './cloud-sync';
import type { CloudMark, LocalSave } from './local-save';

const cloudSave: SaveGame = { ...newSave(), eggs: 100 };
const localSave: SaveGame = { ...newSave(), eggs: 500 };

const session = (over: Partial<SessionResponse> = {}) => baseSession({ save: cloudSave, ...over });
/** The fake server, opening on the cloud save of these tests unless a test says otherwise */
const fakeApi = (over: Partial<CloudApi> = {}) =>
  fakeServer({ openSession: () => Promise.resolve(ok(session())), ...over });
const local = (cloud: Partial<CloudMark> = {}): LocalSave => ({
  save: localSave,
  playedMs: 1_000,
  firstPrestigeAfterMs: null,
  cloud: { version: 3, dirty: true, userId: 'u1', ...cloud },
});

async function opened(api: CloudApi) {
  const sync = new CloudSync(api);
  await sync.open(null);
  return sync;
}

describe('which save is played (ADR 0003, "Opening the game")', () => {
  it('is the cloud save when there is no local copy, or it was already sent', () => {
    expect(chooseSave(null, session())).toBe('cloud');
    expect(chooseSave(local({ dirty: false }), session())).toBe('cloud');
  });

  it('is the local copy when only this device has opened the game since the last answer', () => {
    expect(chooseSave(local({ version: 3 }), session({ version: 4 }))).toBe('local');
  });

  it('is the cloud save when the version rose by more: another device saved in between', () => {
    expect(chooseSave(local({ version: 3 }), session({ version: 5 }))).toBe('cloud');
    expect(chooseSave(local({ version: 3 }), session({ version: 9 }))).toBe('cloud');
  });

  it('is the cloud save when the copy belongs to another account, or to none that has a version', () => {
    expect(chooseSave(local({ userId: 'someone-else' }), session())).toBe('cloud');
    expect(chooseSave(local({ version: null }), session())).toBe('cloud');
  });

  it('is the local copy played before there was an account, for a brand-new account', () => {
    expect(chooseSave(local({ userId: null, version: null }), session({ version: 1 }))).toBe(
      'local',
    );
  });

  it('is the cloud save for that same copy when the account already has a game', () => {
    expect(chooseSave(local({ userId: null, version: null }), session({ version: 2 }))).toBe(
      'cloud',
    );
  });
});

describe('the pause between tries while the server is away', () => {
  it('grows from 15 s to 30 s to 60 s and stays there', () => {
    expect([1, 2, 3, 4, 20].map(retryDelayMs)).toEqual([15_000, 30_000, 60_000, 60_000, 60_000]);
  });

  it('never goes below 15 s, even for a count that makes no sense', () => {
    expect(retryDelayMs(0)).toBe(15_000);
    expect(retryDelayMs(-3)).toBe(15_000);
  });
});

describe('opening the game', () => {
  it('plays the cloud save, shows what was earned away and remembers the version', async () => {
    const offline = { seconds: 3_600, eggs: 1_200, goldenEggs: 0 };
    const sync = new CloudSync(
      fakeApi({ openSession: () => Promise.resolve(ok(session({ offline, flagged: true }))) }),
    );
    const outcome = await sync.open(null);
    expect(outcome).toEqual({
      kind: 'ready',
      use: 'cloud',
      save: cloudSave,
      user: session().user,
      offline,
      flagged: true,
    });
    expect(sync.mark).toEqual({ version: 4, userId: 'u1' });
  });

  it('plays the local copy when it holds progress, and shows no earnings it overwrote', async () => {
    const offline = { seconds: 3_600, eggs: 1_200, goldenEggs: 0 };
    const sync = new CloudSync(
      fakeApi({ openSession: () => Promise.resolve(ok(session({ offline }))) }),
    );
    const outcome = await sync.open(local({ version: 3 }));
    expect(outcome).toMatchObject({ kind: 'ready', use: 'local', save: localSave, offline: null });
  });

  it('asks for the local copy only when the server has answered', async () => {
    const order: string[] = [];
    const api = fakeApi({
      openSession: () => {
        order.push('answered');
        return Promise.resolve(ok(session({ version: 4 })));
      },
    });
    const outcome = await new CloudSync(api).open(() => {
      order.push('asked');
      return local({ version: 3 });
    });
    expect(order).toEqual(['answered', 'asked']);
    expect(outcome).toMatchObject({ use: 'local', save: localSave });
  });

  it('takes the cloud save when asked to, whatever the local copy holds (Continue here)', async () => {
    const sync = new CloudSync(fakeApi());
    expect(await sync.open(null)).toMatchObject({ use: 'cloud', save: cloudSave });
  });

  it('creates a guest when this device has no account yet, then opens again', async () => {
    const api = fakeApi({
      openSession: vi
        .fn<CloudApi['openSession']>()
        .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
        .mockResolvedValueOnce(ok(session({ version: 1 }))),
    });
    const sync = new CloudSync(api);
    const outcome = await sync.open(local({ userId: null, version: null }));
    expect(api.createGuest).toHaveBeenCalledTimes(1);
    expect(api.openSession).toHaveBeenCalledTimes(2);
    expect(outcome).toMatchObject({ use: 'local', save: localSave });
  });

  it('plays the local copy on a guest made just now, whatever its mark says: its account is out of reach', async () => {
    const api = fakeApi({
      openSession: vi
        .fn<CloudApi['openSession']>()
        .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
        .mockResolvedValueOnce(
          ok(session({ user: { id: 'u2', username: null, guest: true }, version: 1 })),
        ),
    });
    const sync = new CloudSync(api);
    // Cookies were cleared but the copy stayed: it belongs to u1 and was already sent
    const outcome = await sync.open(local({ dirty: false, userId: 'u1', version: 9 }));
    expect(outcome).toMatchObject({ use: 'local', save: localSave });
    expect(sync.mark).toEqual({ version: 1, userId: 'u2' });
  });

  it('takes the cloud save on a guest made just now when there is no local copy', async () => {
    const api = fakeApi({
      openSession: vi
        .fn<CloudApi['openSession']>()
        .mockResolvedValueOnce(refused('UNAUTHENTICATED', 401))
        .mockResolvedValueOnce(ok(session({ version: 1 }))),
    });
    expect(await new CloudSync(api).open(null)).toMatchObject({ use: 'cloud', save: cloudSave });
  });

  it('keeps playing when the guest cannot be created', async () => {
    const sync = new CloudSync(
      fakeApi({
        openSession: () => Promise.resolve(refused('UNAUTHENTICATED', 401)),
        createGuest: () => Promise.resolve(unreachable),
      }),
    );
    expect(await sync.open(null)).toEqual({ kind: 'unreachable' });
    expect(sync.isOpen).toBe(false);
  });

  it('keeps playing when the server cannot be reached, and sends nothing until it can', async () => {
    const api = fakeApi({ openSession: () => Promise.resolve(unreachable) });
    const sync = new CloudSync(api);
    expect(await sync.open(local())).toEqual({ kind: 'unreachable' });
    expect(await sync.save(localSave)).toEqual({ kind: 'closed' });
    expect(api.putSave).not.toHaveBeenCalled();
  });

  it('does not create a guest for any other refusal', async () => {
    const api = fakeApi({ openSession: () => Promise.resolve(refused('INVALID_REQUEST', 400)) });
    expect(await new CloudSync(api).open(null)).toEqual({ kind: 'unreachable' });
    expect(api.createGuest).not.toHaveBeenCalled();
  });
});

describe('saving', () => {
  it('sends the session and the version of the last answer, and the next save builds on it', async () => {
    const api = fakeApi();
    const sync = await opened(api);
    expect(await sync.save(localSave)).toEqual({ kind: 'saved', version: 5, flagged: false });
    await sync.save(localSave);
    expect(
      api.putSave.mock.calls.map(([request]) => [request.sessionId, request.baseVersion]),
    ).toEqual([
      ['s1', 4],
      ['s1', 5],
    ]);
    expect(sync.mark).toEqual({ version: 6, userId: 'u1' });
  });

  it('passes the flag of the server on', async () => {
    const sync = await opened(
      fakeApi({
        putSave: () => Promise.resolve(ok({ version: 5, savedAt: 2_000, flagged: true })),
      }),
    );
    expect(await sync.save(localSave)).toMatchObject({ kind: 'saved', flagged: true });
  });

  it('runs one save at a time: the saves that start meanwhile become one, with the newest state', async () => {
    let finishFirst: (
      result: ApiResult<{ version: number; savedAt: number; flagged: boolean }>,
    ) => void = () => undefined;
    const putSave = vi
      .fn<CloudApi['putSave']>()
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(ok({ version: 6, savedAt: 3_000, flagged: false }));
    const sync = await opened(fakeApi({ putSave }));
    const eggs = (n: number): SaveGame => ({ ...newSave(), eggs: n });

    const first = sync.save(eggs(1));
    const second = sync.save(eggs(2));
    const third = sync.save(eggs(3));
    const fourth = sync.save(eggs(4));
    expect(putSave).toHaveBeenCalledTimes(1);

    finishFirst(ok({ version: 5, savedAt: 2_000, flagged: false }));
    const outcomes = await Promise.all([first, second, third, fourth]);

    expect(putSave).toHaveBeenCalledTimes(2);
    expect(putSave.mock.calls[1]![0]).toMatchObject({ baseVersion: 5, save: { eggs: 4 } });
    expect(new Set(outcomes.map((outcome) => JSON.stringify(outcome)))).toEqual(
      new Set([JSON.stringify({ kind: 'saved', version: 6, flagged: false })]),
    );
  });

  it('lets the page closing keep its request alive, even when it joins a save that is running', async () => {
    let finishFirst: (
      result: ApiResult<{ version: number; savedAt: number; flagged: boolean }>,
    ) => void = () => undefined;
    const putSave = vi
      .fn<CloudApi['putSave']>()
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValue(ok({ version: 6, savedAt: 3_000, flagged: false }));
    const sync = await opened(fakeApi({ putSave }));

    const done = sync.save(localSave);
    void sync.save(localSave, { keepalive: true });
    void sync.save(localSave);
    finishFirst(ok({ version: 5, savedAt: 2_000, flagged: false }));
    await done;

    expect(putSave.mock.calls[0]![1]).toEqual({ keepalive: false });
    expect(putSave.mock.calls[1]![1]).toEqual({ keepalive: true });
  });

  it('can save again after an answer', async () => {
    const api = fakeApi();
    const sync = await opened(api);
    await sync.save(localSave);
    await sync.save(localSave);
    expect(api.putSave).toHaveBeenCalledTimes(2);
  });

  it('is "unreachable" when the server cannot be reached, and tries again with the same version', async () => {
    const putSave = vi
      .fn<CloudApi['putSave']>()
      .mockResolvedValueOnce(unreachable)
      .mockResolvedValueOnce(ok({ version: 5, savedAt: 2_000, flagged: false }));
    const sync = await opened(fakeApi({ putSave }));
    expect(await sync.save(localSave)).toEqual({ kind: 'unreachable' });
    expect(sync.mark).toEqual({ version: 4, userId: 'u1' });
    expect(await sync.save(localSave)).toMatchObject({ kind: 'saved' });
    expect(putSave.mock.calls.map(([request]) => request.baseVersion)).toEqual([4, 4]);
  });

  it('leaves the state that waited behind a failed save to the caller, who tries again later', async () => {
    let failFirst: (result: ApiResult<never>) => void = () => undefined;
    const putSave = vi
      .fn<CloudApi['putSave']>()
      .mockImplementationOnce(() => new Promise((resolve) => (failFirst = resolve)));
    const sync = await opened(fakeApi({ putSave }));
    const first = sync.save(localSave);
    const second = sync.save(localSave);
    failFirst(unreachable);
    expect(await Promise.all([first, second])).toEqual([
      { kind: 'unreachable' },
      { kind: 'unreachable' },
    ]);
    expect(putSave).toHaveBeenCalledTimes(1);
  });

  it('stops saving when the game was opened on another device (SESSION_REPLACED)', async () => {
    const api = fakeApi({ putSave: vi.fn(() => Promise.resolve(refused('SESSION_REPLACED'))) });
    const sync = await opened(api);
    expect(await sync.save(localSave)).toEqual({ kind: 'replaced' });
    expect(sync.isOpen).toBe(false);
    expect(await sync.save(localSave)).toEqual({ kind: 'closed' });
    expect(api.putSave).toHaveBeenCalledTimes(1);
  });

  it('plays on from the cloud save after "Continue here"', async () => {
    const putSave = vi
      .fn<CloudApi['putSave']>()
      .mockResolvedValueOnce(refused('SESSION_REPLACED'))
      .mockResolvedValue(ok({ version: 8, savedAt: 3_000, flagged: false }));
    const openSession = vi
      .fn<CloudApi['openSession']>()
      .mockResolvedValueOnce(ok(session()))
      .mockResolvedValueOnce(ok(session({ sessionId: 's2', version: 7 })));
    const sync = new CloudSync(fakeApi({ putSave, openSession }));
    await sync.open(null);
    await sync.save(localSave);
    expect(await sync.open(null)).toMatchObject({ use: 'cloud', save: cloudSave });
    await sync.save(localSave);
    expect(putSave.mock.calls[1]![0]).toMatchObject({ sessionId: 's2', baseVersion: 7 });
  });

  it('asks to open again when the cloud moved on (STALE_VERSION)', async () => {
    const sync = await opened(
      fakeApi({ putSave: () => Promise.resolve(refused('STALE_VERSION')) }),
    );
    expect(await sync.save(localSave)).toEqual({ kind: 'stale' });
    expect(sync.isOpen).toBe(false);
  });

  it('asks to open again when the device key is gone (UNAUTHENTICATED)', async () => {
    const sync = await opened(
      fakeApi({ putSave: () => Promise.resolve(refused('UNAUTHENTICATED', 401)) }),
    );
    expect(await sync.save(localSave)).toEqual({ kind: 'signed-out' });
    expect(sync.isOpen).toBe(false);
  });

  it('counts a throttled save as not reachable, and keeps the session', async () => {
    const sync = await opened(
      fakeApi({ putSave: () => Promise.resolve(refused('RATE_LIMITED', 429)) }),
    );
    expect(await sync.save(localSave)).toEqual({ kind: 'unreachable' });
    expect(sync.isOpen).toBe(true);
  });

  it('reports a save the server finds invalid, and keeps the session', async () => {
    const sync = await opened(
      fakeApi({ putSave: () => Promise.resolve(refused('INVALID_REQUEST', 400)) }),
    );
    expect(await sync.save(localSave)).toEqual({ kind: 'rejected', code: 'INVALID_REQUEST' });
    expect(sync.isOpen).toBe(true);
  });

  it('sends nothing before the game is open', async () => {
    const api = fakeApi();
    expect(await new CloudSync(api).save(localSave)).toEqual({ kind: 'closed' });
    expect(api.putSave).not.toHaveBeenCalled();
  });
});
