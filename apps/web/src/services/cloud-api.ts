// The calls of the game to its own server (docs/api.md, ADR 0003). Every answer becomes one of three results, so
// the rest of the client never looks at a status code: it worked, the server refused it with an ApiError, or the
// server could not be reached. The last one covers everything that is not a clear answer of our API.

import {
  API_ERROR_CODES,
  API_PREFIX,
  saveGameSchema,
  type AccountResponse,
  type ApiError,
  type FriendRequest,
  type FriendsResponse,
  type LeaderboardResponse,
  type LinkRequest,
  type LoginRequest,
  type PlayerProfile,
  type PutSaveRequest,
  type PutSaveResponse,
  type SessionResponse,
} from '@chicken-farm/shared';

export type ApiResult<T> =
  | { ok: true; value: T }
  /** A clear answer of the API: the code says what to do (SESSION_REPLACED, LINK_CONFLICT …) */
  | { ok: false; kind: 'api'; status: number; error: ApiError['error']; body: unknown }
  /** No clear answer: the request failed, took too long, or was answered with a 5xx or with something that is not an
   * ApiError (the page of a proxy while the API wakes). A throttled request (429 RATE_LIMITED) is a clear answer; the
   * game's own calls treat it as "try later". */
  | { ok: false; kind: 'unreachable' };

/** Render wakes a sleeping API in up to a minute (ADR 0002); a save has no reason to wait that long */
export const OPEN_TIMEOUT_MS = 75_000;
export const SAVE_TIMEOUT_MS = 20_000;

export interface CloudApi {
  createGuest(): Promise<ApiResult<AccountResponse>>;
  openSession(): Promise<ApiResult<SessionResponse>>;
  /** `keepalive` lets the browser finish the request while the page closes */
  putSave(
    request: PutSaveRequest,
    options?: { keepalive?: boolean },
  ): Promise<ApiResult<PutSaveResponse>>;
  link(request: LinkRequest): Promise<ApiResult<AccountResponse>>;
  /** The global leaderboard (§6.3, PBI-31) */
  leaderboard(): Promise<ApiResult<LeaderboardResponse>>;
  /** The friends leaderboard: the player and the friends (§6.4, PBI-32); only for a saved account */
  friendsLeaderboard(): Promise<ApiResult<LeaderboardResponse>>;
  /** Friends (§6.4, PBI-32): every call is for a saved account, a guest gets 403 */
  friends(): Promise<ApiResult<FriendsResponse>>;
  sendFriendRequest(username: string): Promise<ApiResult<FriendRequest>>;
  acceptFriendRequest(id: string): Promise<ApiResult<PlayerProfile>>;
  declineFriendRequest(id: string): Promise<ApiResult<undefined>>;
  removeFriend(userId: string): Promise<ApiResult<undefined>>;
  /** "Delete account" (§6.5, PBI-33): answers 204, so there is nothing to read */
  deleteAccount(): Promise<ApiResult<undefined>>;
  /** "Log in" (§1, PBI-43): this device gets the account's key; the game then opens that account's save */
  login(request: LoginRequest): Promise<ApiResult<AccountResponse>>;
  /** "Log out" (PBI-43): this device forgets the account; 204, and a guest gets 403 */
  logout(): Promise<ApiResult<undefined>>;
  /** "Forgot?" (PBI-27): always 204, whether an account has the email or not */
  requestPasswordReset(email: string): Promise<ApiResult<undefined>>;
}

const isApiError = (body: unknown): body is ApiError => {
  if (typeof body !== 'object' || body === null || !('error' in body)) return false;
  const { error } = body as { error: unknown };
  if (typeof error !== 'object' || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return (
    typeof code === 'string' &&
    (API_ERROR_CODES as readonly string[]).includes(code) &&
    typeof message === 'string'
  );
};

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** The device key is an httpOnly cookie of the same origin: `fetch` sends it by itself */
export function createCloudApi(send: typeof fetch = (...args) => fetch(...args)): CloudApi {
  async function call<T>(
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    path: string,
    timeoutMs: number,
    options: { body?: unknown; keepalive?: boolean; accept?: (body: unknown) => boolean } = {},
  ): Promise<ApiResult<T>> {
    let response: Response;
    try {
      response = await send(`${API_PREFIX}${path}`, {
        method,
        headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        credentials: 'same-origin',
        keepalive: options.keepalive,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      return { ok: false, kind: 'unreachable' };
    }
    const body = await readJson(response);
    if (response.ok) {
      // A success that is not what the contract says (an HTML page with a 200, a save this client cannot read)
      // is not an answer of our API either
      return options.accept && !options.accept(body)
        ? { ok: false, kind: 'unreachable' }
        : { ok: true, value: body as T };
    }
    // 5xx is "try again later"; a 4xx that is not an ApiError comes from something in front of the API
    if (response.status >= 500 || !isApiError(body)) {
      return { ok: false, kind: 'unreachable' };
    }
    return { ok: false, kind: 'api', status: response.status, error: body.error, body };
  }

  const isAccount = (body: unknown) =>
    typeof body === 'object' &&
    body !== null &&
    typeof (body as AccountResponse).user?.id === 'string';
  const isSession = (body: unknown) => {
    const session = body as Partial<SessionResponse> | undefined;
    return (
      typeof session?.sessionId === 'string' &&
      typeof session.version === 'number' &&
      typeof session.user?.id === 'string' &&
      saveGameSchema.safeParse(session.save).success
    );
  };
  const isLeaderboard = (body: unknown) =>
    Array.isArray((body as LeaderboardResponse | undefined)?.entries);
  const isFriends = (body: unknown) =>
    Array.isArray((body as FriendsResponse | undefined)?.friends) &&
    Array.isArray((body as FriendsResponse).incoming) &&
    Array.isArray((body as FriendsResponse).outgoing);
  const isRequest = (body: unknown) =>
    typeof (body as FriendRequest | undefined)?.id === 'string' &&
    typeof (body as FriendRequest).username === 'string';
  const isProfile = (body: unknown) =>
    typeof (body as PlayerProfile | undefined)?.id === 'string' &&
    typeof (body as PlayerProfile).username === 'string';
  const isSaved = (body: unknown) =>
    typeof (body as PutSaveResponse | undefined)?.version === 'number';

  return {
    createGuest: () => call('POST', '/auth/guest', OPEN_TIMEOUT_MS, { accept: isAccount }),
    openSession: () => call('POST', '/session', OPEN_TIMEOUT_MS, { accept: isSession }),
    putSave: (request, options) =>
      call('PUT', '/save', SAVE_TIMEOUT_MS, {
        body: request,
        keepalive: options?.keepalive,
        accept: isSaved,
      }),
    link: (request) =>
      call('POST', '/auth/link', SAVE_TIMEOUT_MS, { body: request, accept: isAccount }),
    leaderboard: () => call('GET', '/leaderboard', SAVE_TIMEOUT_MS, { accept: isLeaderboard }),
    friendsLeaderboard: () =>
      call('GET', '/leaderboard/friends', SAVE_TIMEOUT_MS, { accept: isLeaderboard }),
    friends: () => call('GET', '/friends', SAVE_TIMEOUT_MS, { accept: isFriends }),
    sendFriendRequest: (username) =>
      call('POST', '/friends/requests', SAVE_TIMEOUT_MS, {
        body: { username },
        accept: isRequest,
      }),
    acceptFriendRequest: (id) =>
      call('POST', `/friends/requests/${encodeURIComponent(id)}/accept`, SAVE_TIMEOUT_MS, {
        accept: isProfile,
      }),
    declineFriendRequest: (id) =>
      call('POST', `/friends/requests/${encodeURIComponent(id)}/decline`, SAVE_TIMEOUT_MS),
    removeFriend: (userId) =>
      call('DELETE', `/friends/${encodeURIComponent(userId)}`, SAVE_TIMEOUT_MS),
    deleteAccount: () => call('DELETE', '/account', SAVE_TIMEOUT_MS),
    login: (request) =>
      call('POST', '/auth/login', SAVE_TIMEOUT_MS, { body: request, accept: isAccount }),
    logout: () => call('POST', '/auth/logout', SAVE_TIMEOUT_MS),
    requestPasswordReset: (email) =>
      call('POST', '/auth/password-reset', SAVE_TIMEOUT_MS, { body: { email } }),
  };
}
