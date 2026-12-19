import { afterEach, describe, expect, it, vi } from 'vitest';
import { newSave } from '@chicken-farm/shared';
import { OPEN_TIMEOUT_MS, SAVE_TIMEOUT_MS, createCloudApi } from './cloud-api';

const session = {
  user: { id: 'u1', username: null, guest: true },
  sessionId: 's1',
  version: 1,
  savedAt: 1_000,
  save: newSave(),
  offline: null,
  flagged: false,
};

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
const apiError = (code: string, status: number, extra: object = {}) =>
  json({ error: { code, message: 'No.', ...extra } }, status);

/** An API whose `fetch` is the given function; the calls it received are in `send.mock.calls` */
function apiWith(answer: () => Promise<Response>) {
  const send = vi.fn<typeof fetch>(() => answer());
  return { api: createCloudApi(send), send };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what the game sends (docs/api.md)', () => {
  it('asks its own origin, with the device key cookie, for the session', async () => {
    const { api, send } = apiWith(() => json(session));
    await api.openSession();
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('/api/session');
    expect(init).toMatchObject({ method: 'POST', credentials: 'same-origin' });
  });

  it('creates a guest with POST /api/auth/guest', async () => {
    const { api, send } = apiWith(() => json({ user: session.user }, 201));
    expect(await api.createGuest()).toEqual({ ok: true, value: { user: session.user } });
    expect(send.mock.calls[0]![0]).toBe('/api/auth/guest');
  });

  it('puts the save as JSON, and asks the browser to finish it when the page closes', async () => {
    const { api, send } = apiWith(() => json({ version: 2, savedAt: 2_000, flagged: false }));
    const request = { sessionId: 's1', baseVersion: 1, save: newSave() };
    await api.putSave(request, { keepalive: true });
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('/api/save');
    expect(init).toMatchObject({
      method: 'PUT',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
    });
    expect(JSON.parse(init!.body as string)).toEqual(request);
  });

  it('links a guest with POST /api/auth/link', async () => {
    const { api, send } = apiWith(() => json({ user: { ...session.user, guest: false } }));
    const link = {
      method: 'password',
      email: 'hen@example.com',
      username: 'Hen_1',
      password: 'correct horse battery',
    } as const;
    expect((await api.link(link)).ok).toBe(true);
    expect(send.mock.calls[0]![0]).toBe('/api/auth/link');
    expect(JSON.parse(send.mock.calls[0]![1]!.body as string)).toEqual(link);
  });

  it('deletes the account with DELETE /api/account, which answers 204 with nothing to read', async () => {
    const { api, send } = apiWith(() => Promise.resolve(new Response(null, { status: 204 })));
    expect(await api.deleteAccount()).toEqual({ ok: true, value: undefined });
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('/api/account');
    expect(init).toMatchObject({ method: 'DELETE', credentials: 'same-origin' });
    expect(init!.body).toBeUndefined();
  });

  it('asks for the leaderboard with GET /api/leaderboard and hands over what it says', async () => {
    const board = { entries: [{ rank: 1, username: 'Hen_1', level: 2, xp: 1500 }], me: null };
    const { api, send } = apiWith(() => json(board));
    expect(await api.leaderboard()).toEqual({ ok: true, value: board });
    const [url, init] = send.mock.calls[0]!;
    expect(url).toBe('/api/leaderboard');
    expect(init).toMatchObject({ method: 'GET', credentials: 'same-origin' });
    // An answer that is not a leaderboard (a page of a proxy with a 200) is not one
    const page = apiWith(() => json({ hello: 'world' }));
    expect(await page.api.leaderboard()).toEqual({ ok: false, kind: 'unreachable' });
  });

  it('reads the friends leaderboard with GET /api/leaderboard/friends, and takes only a leaderboard for one', async () => {
    const board = { entries: [{ rank: 1, username: 'Hen_1', level: 2, xp: 1500 }], me: null };
    const { api, send } = apiWith(() => json(board));
    expect(await api.friendsLeaderboard()).toEqual({ ok: true, value: board });
    expect(send.mock.calls[0]![0]).toBe('/api/leaderboard/friends');
    expect(send.mock.calls[0]![1]).toMatchObject({ method: 'GET', credentials: 'same-origin' });
    const page = apiWith(() => json({ hello: 'world' }));
    expect(await page.api.friendsLeaderboard()).toEqual({ ok: false, kind: 'unreachable' });
  });

  it('talks to the friends routes (docs/api.md): the list, a request by username, accept, decline, remove', async () => {
    const hen = {
      id: 'u2',
      username: 'Hen_2',
      level: 3,
      prestigeCount: 0,
      maxChickenLevel: 4,
      achievements: 1,
    };
    const none = { friends: [], incoming: [], outgoing: [] };
    const nothing = () => Promise.resolve(new Response(null, { status: 204 }));
    const unreachable = { ok: false, kind: 'unreachable' };

    const list = apiWith(() => json(none));
    expect(await list.api.friends()).toEqual({ ok: true, value: none });
    expect(list.send.mock.calls[0]![0]).toBe('/api/friends');
    expect(list.send.mock.calls[0]![1]).toMatchObject({ method: 'GET' });
    // Something that is not a list of friends is not one, whichever part is missing
    for (const body of [{ friends: [] }, { friends: [], incoming: [] }, { hello: 'world' }]) {
      expect(await apiWith(() => json(body)).api.friends()).toEqual(unreachable);
    }

    const ask = apiWith(() => json({ id: 'r1', username: 'Hen_2' }, 201));
    expect(await ask.api.sendFriendRequest('Hen_2')).toEqual({
      ok: true,
      value: { id: 'r1', username: 'Hen_2' },
    });
    const [askUrl, askInit] = ask.send.mock.calls[0]!;
    expect(askUrl).toBe('/api/friends/requests');
    expect(askInit).toMatchObject({ method: 'POST', body: JSON.stringify({ username: 'Hen_2' }) });
    expect(await apiWith(() => json({ hello: 'world' })).api.sendFriendRequest('x')).toEqual(
      unreachable,
    );

    const accept = apiWith(() => json(hen));
    expect(await accept.api.acceptFriendRequest('r 1')).toEqual({ ok: true, value: hen });
    expect(accept.send.mock.calls[0]![0]).toBe('/api/friends/requests/r%201/accept');
    expect(accept.send.mock.calls[0]![1]).toMatchObject({ method: 'POST' });
    expect(await apiWith(() => json({ hello: 'world' })).api.acceptFriendRequest('r1')).toEqual(
      unreachable,
    );

    const decline = apiWith(nothing);
    expect(await decline.api.declineFriendRequest('r1')).toEqual({ ok: true, value: undefined });
    expect(decline.send.mock.calls[0]![0]).toBe('/api/friends/requests/r1/decline');
    expect(decline.send.mock.calls[0]![1]).toMatchObject({ method: 'POST' });

    const remove = apiWith(nothing);
    expect(await remove.api.removeFriend('u2')).toEqual({ ok: true, value: undefined });
    expect(remove.send.mock.calls[0]![0]).toBe('/api/friends/u2');
    expect(remove.send.mock.calls[0]![1]).toMatchObject({ method: 'DELETE' });

    // The code of a refusal reaches the caller
    const refusal = apiWith(() => apiError('NOT_FOUND', 404));
    expect(await refusal.api.sendFriendRequest('nobody')).toMatchObject({
      ok: false,
      kind: 'api',
      status: 404,
      error: { code: 'NOT_FOUND' },
    });
  });

  it('logs in, logs out and asks for a new password with the routes of the contract (PBI-43)', async () => {
    const account = { user: { id: 'u1', username: 'Hen_1', guest: false } };
    const signedIn = apiWith(() => json(account));
    expect(await signedIn.api.login({ login: 'Hen_1', password: 'secret pass' })).toEqual({
      ok: true,
      value: account,
    });
    expect(signedIn.send.mock.calls[0]).toMatchObject([
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ login: 'Hen_1', password: 'secret pass' }) },
    ]);
    const empty = apiWith(() => Promise.resolve(new Response(null, { status: 204 })));
    expect((await empty.api.logout()).ok).toBe(true);
    expect(empty.send.mock.calls[0]).toMatchObject(['/api/auth/logout', { method: 'POST' }]);
    expect((await empty.api.requestPasswordReset('hen@example.com')).ok).toBe(true);
    expect(empty.send.mock.calls[1]).toMatchObject([
      '/api/auth/password-reset',
      { method: 'POST', body: JSON.stringify({ email: 'hen@example.com' }) },
    ]);
    // A 200 that is not an account is not an answer of the API
    expect(
      await apiWith(() => json({ hello: 'world' })).api.login({ login: 'x', password: 'y' }),
    ).toEqual({
      ok: false,
      kind: 'unreachable',
    });
  });

  it('waits a minute for the server to wake up, but not for a save', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    const { api } = apiWith(() => json(session));
    await api.openSession();
    await api.createGuest();
    expect(timeout).toHaveBeenNthCalledWith(1, OPEN_TIMEOUT_MS);
    expect(timeout).toHaveBeenNthCalledWith(2, OPEN_TIMEOUT_MS);
    await api.putSave({ sessionId: 's1', baseVersion: 1, save: newSave() });
    expect(timeout).toHaveBeenLastCalledWith(SAVE_TIMEOUT_MS);
    expect(OPEN_TIMEOUT_MS).toBeGreaterThan(60_000);
    expect(SAVE_TIMEOUT_MS).toBeLessThan(OPEN_TIMEOUT_MS);
  });
});

describe('what the answers mean (ADR 0003, "When the server cannot be reached")', () => {
  it('hands over what the server said', async () => {
    const { api } = apiWith(() => json(session));
    expect(await api.openSession()).toEqual({ ok: true, value: session });
  });

  it('keeps a refusal of the API, with its code and the whole body', async () => {
    const { api } = apiWith(() =>
      apiError('LINK_CONFLICT', 409, { guestLevel: 4, existingLevel: 9 }),
    );
    const result = await api.link({
      method: 'password',
      email: 'hen@example.com',
      username: 'Hen_1',
      password: 'correct horse battery',
    });
    expect(result).toMatchObject({ ok: false, kind: 'api', status: 409 });
    if (result.ok || result.kind !== 'api') throw new Error('expected a refusal');
    expect(result.error.code).toBe('LINK_CONFLICT');
    expect(result.body).toMatchObject({ error: { guestLevel: 4, existingLevel: 9 } });
  });

  it('keeps a throttling of the API as a refusal: a form can say "too many tries"', async () => {
    const { api } = apiWith(() => apiError('RATE_LIMITED', 429));
    expect(await api.openSession()).toMatchObject({
      ok: false,
      kind: 'api',
      status: 429,
      error: { code: 'RATE_LIMITED' },
    });
  });

  it.each([
    ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
    [
      'a request takes too long',
      () => Promise.reject(new DOMException('timed out', 'TimeoutError')),
    ],
    ['the server fails (500)', () => apiError('INVALID_REQUEST', 500)],
    [
      'the server answers with a proxy page while it wakes (502)',
      () => Promise.resolve(new Response('<html>Bad gateway</html>', { status: 502 })),
    ],
    [
      'a proxy throttles it (429 without an ApiError)',
      () => Promise.resolve(new Response('Slow down', { status: 429 })),
    ],
    [
      'a 4xx comes from something that is not the API',
      () => Promise.resolve(new Response('Not found', { status: 404 })),
    ],
    ['a 4xx has an error code the game does not know', () => apiError('SOMETHING_NEW', 400)],
    ['a 200 is a page and not JSON', () => Promise.resolve(new Response('<html>Hello</html>'))],
    ['a 200 is not a session', () => json({ hello: 'world' })],
    [
      'the save in the answer is not one this version can read',
      () => json({ ...session, save: { eggs: -1 } }),
    ],
  ])('is "unreachable" when %s', async (_, answer) => {
    const { api } = apiWith(answer);
    expect(await api.openSession()).toEqual({ ok: false, kind: 'unreachable' });
  });

  it('does not take a save answer without a version for a saved game', async () => {
    const { api } = apiWith(() => json({ saved: true }));
    expect(await api.putSave({ sessionId: 's1', baseVersion: 1, save: newSave() })).toEqual({
      ok: false,
      kind: 'unreachable',
    });
  });

  it('does not take an account answer without a user for an account', async () => {
    const { api } = apiWith(() => json({}));
    expect(await api.createGuest()).toEqual({ ok: false, kind: 'unreachable' });
  });
});
