// A fake server for the tests of the client's side of PBI-34: answers like a healthy server unless a test says otherwise.
import { vi } from 'vitest';
import { newSave, type SessionResponse } from '@chicken-farm/shared';
import type { ApiResult, CloudApi } from '../services/cloud-api';

export const session = (over: Partial<SessionResponse> = {}): SessionResponse => ({
  user: { id: 'u1', username: null, guest: true },
  sessionId: 's1',
  version: 4,
  savedAt: 1_000,
  save: newSave(),
  offline: null,
  flagged: false,
  ...over,
});

export const ok = <T>(value: T): ApiResult<T> => ({ ok: true, value });

/** A clear refusal of the API with this code (SESSION_REPLACED, STALE_VERSION, UNAUTHENTICATED …) */
export const refused = (code: string, status = 409): ApiResult<never> => ({
  ok: false,
  kind: 'api',
  status,
  error: { code, message: 'No.' } as never,
  body: {},
});

/** No answer: network, timeout, 5xx, a proxy page */
export const unreachable: ApiResult<never> = { ok: false, kind: 'unreachable' };

/** The answer of POST /api/auth/link when the email already has a game: both levels (LinkConflictError) */
export const conflict = (guestLevel: number, existingLevel: number): ApiResult<never> => ({
  ok: false,
  kind: 'api',
  status: 409,
  error: { code: 'LINK_CONFLICT', message: 'This account already has a game.' },
  body: {
    error: {
      code: 'LINK_CONFLICT',
      message: 'This account already has a game.',
      guestLevel,
      existingLevel,
    },
  },
});

/** Every call is a mock; `putSave` raises the version by one each time, starting after 4 */
export function fakeApi(over: Partial<CloudApi> = {}) {
  let version = 4;
  return {
    createGuest: vi.fn<CloudApi['createGuest']>(
      over.createGuest ?? (() => Promise.resolve(ok({ user: session().user }))),
    ),
    openSession: vi.fn<CloudApi['openSession']>(
      over.openSession ?? (() => Promise.resolve(ok(session()))),
    ),
    putSave: vi.fn<CloudApi['putSave']>(
      over.putSave ??
        (() => {
          version += 1;
          return Promise.resolve(ok({ version, savedAt: 2_000, flagged: false }));
        }),
    ),
    link: vi.fn<CloudApi['link']>(over.link ?? (() => Promise.resolve(unreachable))),
    leaderboard: vi.fn<CloudApi['leaderboard']>(
      over.leaderboard ?? (() => Promise.resolve(ok({ entries: [], me: null }))),
    ),
    friendsLeaderboard: vi.fn<CloudApi['friendsLeaderboard']>(
      over.friendsLeaderboard ?? (() => Promise.resolve(ok({ entries: [], me: null }))),
    ),
    friends: vi.fn<CloudApi['friends']>(
      over.friends ?? (() => Promise.resolve(ok({ friends: [], incoming: [], outgoing: [] }))),
    ),
    sendFriendRequest: vi.fn<CloudApi['sendFriendRequest']>(
      over.sendFriendRequest ?? ((username) => Promise.resolve(ok({ id: 'r-new', username }))),
    ),
    acceptFriendRequest: vi.fn<CloudApi['acceptFriendRequest']>(
      over.acceptFriendRequest ?? (() => Promise.resolve(unreachable)),
    ),
    declineFriendRequest: vi.fn<CloudApi['declineFriendRequest']>(
      over.declineFriendRequest ?? (() => Promise.resolve(ok(undefined))),
    ),
    removeFriend: vi.fn<CloudApi['removeFriend']>(
      over.removeFriend ?? (() => Promise.resolve(ok(undefined))),
    ),
    login: vi.fn<CloudApi['login']>(over.login ?? (() => Promise.resolve(unreachable))),
    logout: vi.fn<CloudApi['logout']>(over.logout ?? (() => Promise.resolve(ok(undefined)))),
    requestPasswordReset: vi.fn<CloudApi['requestPasswordReset']>(
      over.requestPasswordReset ?? (() => Promise.resolve(ok(undefined))),
    ),
    deleteAccount: vi.fn<CloudApi['deleteAccount']>(
      over.deleteAccount ?? (() => Promise.resolve(ok(undefined))),
    ),
  };
}
