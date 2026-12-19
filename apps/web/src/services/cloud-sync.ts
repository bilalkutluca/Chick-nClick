// How the game uses the server (ADR 0003): which save is played when the game opens, one save at a time, and what
// each answer of the server means. No React and no timers here: the screen decides when to save and when to retry,
// this decides what happened.

import type { AccountResponse, OfflineSummary, SaveGame } from '@chicken-farm/shared';
import type { CloudApi } from './cloud-api';
import type { LocalSave } from './local-save';

/** The pause before the next try while the server cannot be reached: 15 s, 30 s, 60 s, then every 60 s */
const RETRY_DELAYS_MS = [15_000, 30_000, 60_000] as const;

/** `failures` is how many tries in a row have failed so far (1 after the first) */
export function retryDelayMs(failures: number): number {
  const index = Math.min(Math.max(failures, 1), RETRY_DELAYS_MS.length) - 1;
  return RETRY_DELAYS_MS[index]!;
}

/**
 * Which of the two saves is played after the server has answered (ADR 0003, "Opening the game"). The copy in this
 * browser wins only when it holds progress the cloud does not have; in every other case the cloud wins.
 */
export function chooseSave(
  local: LocalSave | null,
  session: { user: { id: string }; version: number },
): 'local' | 'cloud' {
  if (local === null || !local.cloud.dirty) return 'cloud';
  const { userId, version } = local.cloud;
  // Played before there was an account: only a brand-new account has nothing to lose
  if (userId === null) return session.version === 1 ? 'local' : 'cloud';
  // Same account, and the version rose by exactly this device's own opening: nobody else saved in between
  const nobodyElseSaved = version !== null && session.version === version + 1;
  return userId === session.user.id && nobodyElseSaved ? 'local' : 'cloud';
}

export type OpenOutcome =
  | {
      kind: 'ready';
      /** `local`: the caller keeps playing its own copy and sends it with `save`; `cloud`: `save` replaces it */
      use: 'local' | 'cloud';
      save: SaveGame;
      user: AccountResponse['user'];
      /** Only for `cloud`: with the local copy the cloud's earnings were overwritten and never received */
      offline: OfflineSummary | null;
      flagged: boolean;
    }
  /** Network, timeout, 5xx, a page of a proxy, or anything else that is not a clear answer: keep playing, try later */
  | { kind: 'unreachable' };

export type SaveOutcome =
  | { kind: 'saved'; version: number; flagged: boolean }
  | { kind: 'unreachable' }
  /** SESSION_REPLACED: the game was opened on another device; saving has stopped */
  | { kind: 'replaced' }
  /** STALE_VERSION: the cloud moved on; open again and continue from it (§6.2) */
  | { kind: 'stale' }
  /** The device key is gone or unknown: open again, which creates a guest */
  | { kind: 'signed-out' }
  /** Something the game does not expect (an invalid save): not saved, try again later */
  | { kind: 'rejected'; code: string }
  /** No session is open, nothing was sent */
  | { kind: 'closed' };

interface Queued {
  save: SaveGame;
  keepalive: boolean;
}

export class CloudSync {
  private session: { sessionId: string; version: number; userId: string } | null = null;
  /** The save in flight, and while it runs the newest state that is waiting behind it */
  private running: Promise<SaveOutcome> | null = null;
  private queued: Queued | null = null;

  constructor(private readonly api: CloudApi) {}

  /** What the local copy has to remember about the cloud after an answer; null before the game is open */
  get mark(): { version: number; userId: string } | null {
    return this.session && { version: this.session.version, userId: this.session.userId };
  }

  get isOpen(): boolean {
    return this.session !== null;
  }

  /**
   * Starts the only active session. A device without an account gets a guest first. Pass the local copy to let it
   * win when it holds progress; pass null (Continue here, a stale version) to take the cloud save. A function is
   * called when the server has **answered**, not when the request was sent: the first answer of a sleeping server
   * takes up to a minute, and what the player did meanwhile must count.
   */
  async open(localCopy: LocalSave | null | (() => LocalSave | null)): Promise<OpenOutcome> {
    let result = await this.api.openSession();
    let createdGuest = false;
    if (!result.ok && result.kind === 'api' && result.error.code === 'UNAUTHENTICATED') {
      const guest = await this.api.createGuest();
      if (!guest.ok) return { kind: 'unreachable' };
      createdGuest = true;
      result = await this.api.openSession();
    }
    if (!result.ok) return { kind: 'unreachable' };

    const { user, sessionId, version, save, offline, flagged } = result.value;
    this.session = { sessionId, version, userId: user.id };
    const local = typeof localCopy === 'function' ? localCopy() : localCopy;
    // A guest made just now is empty and the account this copy belonged to cannot be reached any more (the device
    // key is gone): the copy is the only game there is, whatever its mark says
    const useLocal =
      local !== null && (createdGuest || chooseSave(local, result.value) === 'local');
    return useLocal
      ? { kind: 'ready', use: 'local', save: local.save, user, offline: null, flagged }
      : { kind: 'ready', use: 'cloud', save, user, offline, flagged };
  }

  /**
   * Sends the state. One save runs at a time: while it does, the newest state waits and goes out when the answer is
   * back, so several triggers in a row are one save. The promise resolves with the outcome of the last save.
   */
  save(save: SaveGame, options: { keepalive?: boolean } = {}): Promise<SaveOutcome> {
    const keepalive = options.keepalive ?? false;
    if (this.running !== null) {
      this.queued = { save, keepalive: keepalive || (this.queued?.keepalive ?? false) };
      return this.running;
    }
    this.running = this.drain({ save, keepalive });
    return this.running;
  }

  private async drain(first: Queued): Promise<SaveOutcome> {
    try {
      let outcome = await this.send(first);
      // Only a saved state is followed by the next one; after any other answer the caller decides what happens
      while (outcome.kind === 'saved' && this.queued !== null) {
        const next = this.queued;
        this.queued = null;
        outcome = await this.send(next);
      }
      return outcome;
    } finally {
      this.queued = null;
      this.running = null;
    }
  }

  /**
   * Forgets the session: the device logged in or out, so a save of the old game must not go out with it (PBI-43). The
   * next `open` starts the session of the new account.
   */
  close(): void {
    this.session = null;
    this.queued = null;
  }

  private async send({ save, keepalive }: Queued): Promise<SaveOutcome> {
    const session = this.session;
    if (session === null) return { kind: 'closed' };
    const result = await this.api.putSave(
      { sessionId: session.sessionId, baseVersion: session.version, save },
      { keepalive },
    );
    if (result.ok) {
      session.version = result.value.version;
      return { kind: 'saved', version: result.value.version, flagged: result.value.flagged };
    }
    if (result.kind === 'unreachable') return { kind: 'unreachable' };

    // The server answered with a refusal: this session cannot save any more
    const { code } = result.error;
    // Throttled: the same as not reachable, try later
    if (code === 'RATE_LIMITED') return { kind: 'unreachable' };
    if (code === 'INVALID_REQUEST') return { kind: 'rejected', code };
    this.session = null;
    if (code === 'SESSION_REPLACED') return { kind: 'replaced' };
    if (code === 'STALE_VERSION') return { kind: 'stale' };
    if (code === 'UNAUTHENTICATED') return { kind: 'signed-out' };
    return { kind: 'rejected', code };
  }
}
