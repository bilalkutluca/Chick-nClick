// The game's connection to the server (PBI-34, ADR 0003): opens the session when the game starts, sends the state, keeps
// the local copy's cloud mark right, and tells the screen what to show. The rules of which save wins and what each
// answer means are in services/cloud-sync.ts; this decides when things happen.

import { useEffect, useMemo, useState, type Dispatch, type MutableRefObject } from 'react';
import type {
  AccountResponse,
  ApiErrorCode,
  FriendRequest,
  FriendsResponse,
  LeaderboardResponse,
  LinkRequest,
  LoginRequest,
  OfflineSummary,
  PlayerProfile,
  SaveGame,
} from '@chicken-farm/shared';
import { newSave } from '@chicken-farm/shared';
import type { PrototypeAction, PrototypeState } from '../engine/prototype';
import type { ApiResult, CloudApi } from '../services/cloud-api';
import { CloudSync, retryDelayMs, type SaveOutcome } from '../services/cloud-sync';
import {
  clearLocalSave,
  writeLocalSave,
  type CloudMark,
  type LocalSave,
} from '../services/local-save';

/**
 * `off`: no server (tests, prepared test states); `connecting`: the first answer is awaited, the game is already
 * playable; `offline`: the server cannot be reached, so the game plays on its local copy and tries again;
 * `replaced`: the game was opened on another device; `deleted`: the player deleted the account, so nothing is sent
 * or written any more.
 */
export type CloudLink = 'off' | 'connecting' | 'online' | 'offline' | 'replaced' | 'deleted';

interface CloudView {
  link: CloudLink;
  /** Who the game is played as; null until the server has said */
  user: AccountResponse['user'] | null;
  /** "While you were away …", waiting for Collect */
  offline: OfflineSummary | null;
  /** The flag notice, waiting to be closed (shown once while the page is open) */
  flagged: boolean;
}

/** What "Save your account" came to (ADR 0003, "Saving a guest account") */
export type SaveAccountOutcome =
  | { kind: 'saved'; user: AccountResponse['user'] }
  /** The account already has a game: both levels, and the same request has to be sent again with `keep` */
  | { kind: 'conflict'; guestLevel: number; existingLevel: number }
  /** The server said no: USERNAME_TAKEN, INVALID_CREDENTIALS, RATE_LIMITED … */
  | { kind: 'refused'; code: ApiErrorCode }
  | { kind: 'unreachable' };

/** What asking for the leaderboard came to (PBI-31, §6.3) */
export type LeaderboardOutcome =
  | { kind: 'ready'; leaderboard: LeaderboardResponse }
  | { kind: 'refused'; code: ApiErrorCode }
  | { kind: 'unreachable' };

/** What a call of the friends window came to: what the server said, a refusal with its code, or no answer (PBI-32) */
export type Answer<T> =
  { kind: 'ready'; value: T } | { kind: 'refused'; code: ApiErrorCode } | { kind: 'unreachable' };

/** The friends of a saved account (§6.4): every call needs a saved account, a guest gets a refusal */
export interface FriendsActions {
  load: () => Promise<Answer<FriendsResponse>>;
  send: (username: string) => Promise<Answer<FriendRequest>>;
  accept: (id: string) => Promise<Answer<PlayerProfile>>;
  decline: (id: string) => Promise<Answer<undefined>>;
  remove: (userId: string) => Promise<Answer<undefined>>;
}

/** What "Log in", "Log out" or "Forgot?" came to (PBI-43) */
export type AccountOutcome =
  { kind: 'done' } | { kind: 'refused'; code: ApiErrorCode } | { kind: 'unreachable' };

/** What "Delete account" came to (PBI-33, GDD §6.5) */
export type DeleteAccountOutcome =
  { kind: 'deleted' } | { kind: 'refused'; code: ApiErrorCode } | { kind: 'unreachable' };

export interface Cloud extends CloudView {
  /** The global leaderboard: the top 100 by XP and the player's own entry (null for a guest and a flagged account) */
  loadLeaderboard: (scope?: 'global' | 'friends') => Promise<LeaderboardOutcome>;
  friends: FriendsActions;
  /** Deletes the account with its game on the server and the copy in this browser, and stops all saving */
  deleteAccount: () => Promise<DeleteAccountOutcome>;
  /** Turns the guest into a permanent account; `keep` comes with the second request after a conflict */
  saveAccount: (request: LinkRequest) => Promise<SaveAccountOutcome>;
  /** Logs this device in to an account and plays that account's game (PBI-43) */
  login: (request: LoginRequest) => Promise<AccountOutcome>;
  /** Logs this device out and starts a new guest game; the account and its game stay on the server (PBI-43) */
  logout: () => Promise<AccountOutcome>;
  /** Sends the link to set a new password (PBI-27) */
  requestPasswordReset: (email: string) => Promise<AccountOutcome>;
  collectOffline: () => void;
  dismissFlag: () => void;
  /** "Continue here": takes the game back from the other device and loads the cloud save */
  continueHere: () => void;
}

export interface CloudPush {
  keepalive?: boolean;
  /** The state to send, when the latest render has not caught up yet (after "Start over") */
  state?: PrototypeState;
}

export interface CloudControl {
  cloud: Cloud;
  /** The mark the local copy of `save` carries: the cloud version it builds on, its account, and whether it is unsent */
  markOf: (save: SaveGame) => CloudMark;
  /** Sends the state now, unless the cloud already has it or the game is not open; never throws */
  push: (options?: CloudPush) => void;
  /** True once the account was deleted: the game must not write its copy to the browser again (§6.5) */
  isDeleted: () => boolean;
}

interface Options {
  /** null: no server */
  api: CloudApi | null;
  storage: Storage | null;
  latest: MutableRefObject<PrototypeState>;
  /** What the browser held when the game started, with its mark */
  loaded: LocalSave | null;
  dispatch: Dispatch<PrototypeAction>;
}

const sameSave = (a: SaveGame | null, b: SaveGame): boolean =>
  a === b || (a !== null && JSON.stringify(a) === JSON.stringify(b));

function createController({
  api,
  storage,
  latest,
  loaded,
  dispatch,
  update,
}: Options & { update: (change: (view: CloudView) => CloudView) => void }) {
  // What the cloud is known to hold, as far as this device has been told. `save` is null when it is not known to be
  // the state on this device; a copy that was already sent is the cloud's state until it changes.
  const confirmed = {
    version: loaded?.cloud.version ?? null,
    userId: loaded?.cloud.userId ?? null,
    save: loaded && !loaded.cloud.dirty ? loaded.save : null,
  } as { version: number | null; userId: string | null; save: SaveGame | null };
  // A game that was never changed is not a game to send (a visit that has not clicked yet)
  let startSave: SaveGame | null = null;
  const sync = api ? new CloudSync(api) : null;
  let mounted = false;
  let failures = 0;
  // While the server is away the retry timer decides when to try again, not the autosave
  let awayUntilRetry = false;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let flagShown = false;
  // After the account is deleted nothing is sent and nothing is written: a copy written now would bring the game back
  let deleted = false;
  // Between a login or logout and the session of the account that follows: the game on screen is the old account's or
  // a fresh one, and neither may be sent or written as the new account's (PBI-43)
  let switching = false;
  // After a login or logout the copy this device started with is not this account's any more
  let startedOver = false;
  // The open that is running, so a login or logout can wait for it instead of being dropped
  let running: Promise<boolean> | null = null;
  // Who plays, as the last open said: a saved account sends its game before it lets go of this device
  let playingAsGuest = true;
  // Counts the changes of hands: the answer to a save sent for an earlier account is not this account's news
  let hands = 0;

  const markOf = (save: SaveGame): CloudMark => ({
    version: confirmed.version,
    userId: confirmed.userId,
    dirty: !sameSave(confirmed.save, save),
  });

  const writeCache = (state: PrototypeState) => {
    if (!storage || deleted || switching) return;
    writeLocalSave(storage, {
      save: state.game.save,
      playedMs: state.playedMs,
      firstPrestigeAfterMs: state.firstPrestigeAfterMs,
      cloud: markOf(state.game.save),
    });
  };

  const showFlag = () => {
    if (flagShown) return;
    flagShown = true;
    update((v) => ({ ...v, flagged: true }));
  };

  const goOffline = () => {
    failures += 1;
    awayUntilRetry = true;
    update((v) => ({ ...v, link: 'offline' }));
    if (retry) clearTimeout(retry);
    retry = setTimeout(() => void connect(false), retryDelayMs(failures));
  };

  /**
   * The one place that opens: at the start, after the server was away, after another device, a stale version, and after
   * a login or logout. Only one open runs at a time; `force` waits for the running one and opens again, the others are
   * dropped. True when the game is online afterwards.
   */
  async function connect(cloudWins: boolean, force = false): Promise<boolean> {
    if (!sync || deleted) return false;
    if (running) {
      if (!force) return false;
      await running;
    }
    const run = open(cloudWins, force);
    running = run;
    try {
      return await run;
    } finally {
      if (running === run) running = null;
    }
  }

  async function open(cloudWins: boolean, endsSwitch: boolean): Promise<boolean> {
    if (!sync) return false;
    // Chosen when the server has answered, not now: the first answer of a sleeping server takes up to a minute, and
    // the player has been tapping meanwhile
    const localCopy = (): LocalSave | null => {
      const current = latest.current;
      const untouched = (loaded === null || startedOver) && sameSave(startSave, current.game.save);
      return cloudWins || untouched
        ? null
        : {
            save: current.game.save,
            playedMs: current.playedMs,
            firstPrestigeAfterMs: current.firstPrestigeAfterMs,
            cloud: markOf(current.game.save),
          };
    };
    const outcome = await sync.open(localCopy);
    // The session of the new account is open (or the server is away, and the game on screen is a fresh one)
    if (endsSwitch) switching = false;
    if (!mounted) return false;
    if (outcome.kind === 'unreachable') {
      goOffline();
      return false;
    }
    playingAsGuest = outcome.user.guest;
    failures = 0;
    awayUntilRetry = false;
    const mark = sync.mark!;
    confirmed.version = mark.version;
    confirmed.userId = mark.userId;
    confirmed.save = outcome.use === 'cloud' ? outcome.save : null;
    if (outcome.use === 'cloud') {
      dispatch({ type: 'load', save: outcome.save });
      // The cache holds the cloud's game from now on, also if the page closes before the next trigger
      writeCache({ ...latest.current, game: { ...latest.current.game, save: outcome.save } });
    }
    update((v) => ({
      link: 'online',
      user: outcome.user,
      offline: outcome.offline ?? v.offline,
      flagged: v.flagged,
    }));
    if (outcome.flagged) showFlag();
    // The local copy won: the cloud has not got it yet
    if (outcome.use === 'local') push();
    return true;
  }

  function onSaved(sent: SaveGame, outcome: SaveOutcome) {
    if (!mounted) return;
    switch (outcome.kind) {
      case 'saved':
        failures = 0;
        awayUntilRetry = false;
        confirmed.version = outcome.version;
        confirmed.save = sent;
        writeCache(latest.current);
        update((v) => (v.link === 'online' ? v : { ...v, link: 'online' }));
        if (outcome.flagged) showFlag();
        return;
      case 'unreachable':
      case 'rejected':
        goOffline();
        return;
      case 'replaced':
        if (retry) clearTimeout(retry);
        update((v) => ({ ...v, link: 'replaced' }));
        return;
      case 'stale':
        // The cloud moved on: continue from it, without a message (§6.2)
        void connect(true);
        return;
      case 'signed-out':
        void connect(false);
        return;
      case 'closed':
        return;
    }
  }

  function push(options: CloudPush = {}) {
    if (!sync?.isOpen || awayUntilRetry || deleted || switching) return;
    const save = (options.state ?? latest.current).game.save;
    if (sameSave(confirmed.save, save)) return;
    const sentFor = hands;
    void sync.save(save, { keepalive: options.keepalive }).then((outcome) => {
      if (sentFor === hands) onSaved(save, outcome);
    });
  }

  /**
   * Sends the game as it is now and waits for the answer: true when the cloud has it. A login or logout only lets go of
   * an account whose game is safe (PBI-43).
   */
  async function flush(): Promise<boolean> {
    if (!sync?.isOpen || awayUntilRetry || deleted || switching) return false;
    const save = latest.current.game.save;
    if (sameSave(confirmed.save, save)) return true;
    const sentFor = hands;
    const outcome = await sync.save(save);
    if (sentFor !== hands) return false;
    onSaved(save, outcome);
    return outcome.kind === 'saved' && sameSave(confirmed.save, save);
  }

  /**
   * The device changed hands (a login or logout the server accepted): the open that runs ends first, then the old game,
   * its copy and its session are forgotten, a fresh game is on screen, and the new account's session is opened. Its save
   * wins; the fresh game is never sent over it.
   */
  async function changeHands(): Promise<void> {
    switching = true;
    hands += 1;
    if (running) await running;
    sync?.close();
    if (storage) clearLocalSave(storage);
    confirmed.version = null;
    confirmed.userId = null;
    confirmed.save = null;
    startedOver = true;
    startSave = newSave();
    dispatch({ type: 'reset' });
    update((v) => ({ ...v, link: 'connecting', user: null, offline: null }));
    await connect(true, true);
  }

  /** The guest becomes a permanent account; with `keep: "existing"` this device joins the other account's game */
  async function saveAccount(request: LinkRequest): Promise<SaveAccountOutcome> {
    if (!api) return { kind: 'unreachable' };
    // The account that is kept gets the game as it is now
    push();
    const result = await api.link(request);
    if (!result.ok) {
      if (result.kind === 'unreachable') return { kind: 'unreachable' };
      const { code } = result.error;
      const { guestLevel, existingLevel } =
        (result.body as { error?: { guestLevel?: unknown; existingLevel?: unknown } }).error ?? {};
      if (
        code === 'LINK_CONFLICT' &&
        typeof guestLevel === 'number' &&
        typeof existingLevel === 'number'
      ) {
        return { kind: 'conflict', guestLevel, existingLevel };
      }
      return { kind: 'refused', code };
    }
    const { user } = result.value;
    if (request.keep === 'existing') {
      // The guest and its session are gone: open the other account's game and play that
      await connect(true);
    } else {
      update((v) => ({ ...v, user }));
    }
    return { kind: 'saved', user };
  }

  async function loadLeaderboard(
    scope: 'global' | 'friends' = 'global',
  ): Promise<LeaderboardOutcome> {
    if (!api) return { kind: 'unreachable' };
    const result = await (scope === 'friends' ? api.friendsLeaderboard() : api.leaderboard());
    if (result.ok) return { kind: 'ready', leaderboard: result.value };
    return result.kind === 'unreachable'
      ? { kind: 'unreachable' }
      : { kind: 'refused', code: result.error.code };
  }

  async function answer<T>(call: (server: CloudApi) => Promise<ApiResult<T>>): Promise<Answer<T>> {
    if (!api) return { kind: 'unreachable' };
    const result = await call(api);
    if (result.ok) return { kind: 'ready', value: result.value };
    return result.kind === 'unreachable'
      ? { kind: 'unreachable' }
      : { kind: 'refused', code: result.error.code };
  }
  const friends: FriendsActions = {
    load: () => answer((server) => server.friends()),
    send: (username) => answer((server) => server.sendFriendRequest(username)),
    accept: (id) => answer((server) => server.acceptFriendRequest(id)),
    decline: (id) => answer((server) => server.declineFriendRequest(id)),
    remove: (userId) => answer((server) => server.removeFriend(userId)),
  };

  const outcomeOf = (result: ApiResult<unknown>): AccountOutcome =>
    result.ok
      ? { kind: 'done' }
      : result.kind === 'unreachable'
        ? { kind: 'unreachable' }
        : { kind: 'refused', code: result.error.code };

  /**
   * "Log in" (§1): the device now holds the account's key, so the game opens that account's save, which wins over the
   * copy on this device (the guest game played here is left behind, as the window says)
   */
  async function login(request: LoginRequest): Promise<AccountOutcome> {
    if (!api) return { kind: 'unreachable' };
    // A saved account keeps its latest game; a guest's game stays behind, as the window says
    if (!playingAsGuest && !(await flush())) return { kind: 'unreachable' };
    const result = await api.login(request);
    if (!result.ok) return outcomeOf(result);
    await changeHands();
    return { kind: 'done' };
  }

  /**
   * "Log out": the device forgets the account. Its copy here goes too, so the next player on this device starts as a
   * new guest with a new game; the account keeps its game on the server
   */
  async function logout(): Promise<AccountOutcome> {
    if (!api) return { kind: 'unreachable' };
    // The account gets the game as it is now before this device lets go of it; without that nothing changes
    if (!(await flush())) return { kind: 'unreachable' };
    const result = await api.logout();
    // A key that no longer works is logged out already
    const out = result.ok || (result.kind === 'api' && result.error.code === 'UNAUTHENTICATED');
    if (!out) return outcomeOf(result);
    await changeHands();
    return { kind: 'done' };
  }

  async function requestPasswordReset(email: string): Promise<AccountOutcome> {
    if (!api) return { kind: 'unreachable' };
    return outcomeOf(await api.requestPasswordReset(email));
  }

  /** The account and its game are deleted on the server; then the copy in this browser goes, and nothing runs again */
  async function deleteAccount(): Promise<DeleteAccountOutcome> {
    if (!api) return { kind: 'unreachable' };
    const result = await api.deleteAccount();
    // No account for this device is the state the player wanted
    const gone = result.ok || (result.kind === 'api' && result.error.code === 'UNAUTHENTICATED');
    if (!gone) {
      return result.kind === 'unreachable'
        ? { kind: 'unreachable' }
        : { kind: 'refused', code: result.error.code };
    }
    deleted = true;
    if (retry) clearTimeout(retry);
    if (storage) clearLocalSave(storage);
    update((v) => ({ ...v, link: 'deleted', user: null, offline: null }));
    return { kind: 'deleted' };
  }

  return {
    markOf,
    push,
    connect,
    saveAccount,
    deleteAccount,
    login,
    logout,
    requestPasswordReset,
    loadLeaderboard,
    friends,
    // Nothing is written to the browser after a deletion, nor between a login or logout and the next session
    isDeleted: () => deleted || switching,
    start() {
      mounted = true;
      startSave ??= latest.current.game.save;
      void connect(false);
    },
    stop() {
      mounted = false;
      if (retry) clearTimeout(retry);
    },
  };
}

export function useCloud(options: Options): CloudControl {
  const [view, setView] = useState<CloudView>({
    link: options.api ? 'connecting' : 'off',
    user: null,
    offline: null,
    flagged: false,
  });
  // One controller for the life of the screen; React's double start in development finds the first one connecting
  const [controller] = useState(() => createController({ ...options, update: setView }));

  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  const cloud = useMemo<Cloud>(
    () => ({
      ...view,
      saveAccount: controller.saveAccount,
      deleteAccount: controller.deleteAccount,
      login: controller.login,
      logout: controller.logout,
      requestPasswordReset: controller.requestPasswordReset,
      loadLeaderboard: controller.loadLeaderboard,
      friends: controller.friends,
      collectOffline: () => setView((v) => ({ ...v, offline: null })),
      dismissFlag: () => setView((v) => ({ ...v, flagged: false })),
      continueHere: () => void controller.connect(true),
    }),
    [view, controller],
  );

  return {
    cloud,
    markOf: controller.markOf,
    push: controller.push,
    isDeleted: controller.isDeleted,
  };
}
