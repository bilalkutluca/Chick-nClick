import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type Dispatch,
} from 'react';
import { AUTOSAVE_INTERVAL_MS } from '@chicken-farm/shared';
import { newGame } from '../engine/game';
import {
  newPrototype,
  prototypeReducer,
  type PrototypeAction,
  type PrototypeState,
} from '../engine/prototype';
import { testState } from '../engine/test-states';
import type { CloudApi } from '../services/cloud-api';
import { clearLocalSave, loadLocalSave, writeLocalSave } from '../services/local-save';
import { useCloud, type Cloud } from './useCloud';

/** The game saves every 15 seconds, when the tab is hidden and when it closes (§6.2, PBI-09). */
export const AUTOSAVE_MS = AUTOSAVE_INTERVAL_MS;
/** How often the loop runs. It measures the real time between runs, so a throttled tab loses nothing. */
export const TICK_MS = 250;

export interface GameEnv {
  /** The query string; ?state=<name> opens a prepared test state, which is never saved */
  search: string;
  /** localStorage, or null when the browser blocks it */
  storage: Storage | null;
  /** Milliseconds from a monotonic clock, so changing the device clock changes nothing */
  now: () => number;
  /** The wall clock in epoch ms: the feeds and their cooldown run on real time, also while the page is closed (§3.8) */
  wall: () => number;
  random: () => number;
  /** The game's own server (PBI-34, ADR 0003); without it the game plays on the local copy alone. Test states never use it. */
  cloudApi?: CloudApi | null;
}

export interface Game {
  state: PrototypeState;
  dispatch: Dispatch<PrototypeAction>;
  /** Starts a new game and forgets the stored one */
  reset: () => void;
  /** False for test states and when storage is blocked */
  saved: boolean;
  /** Opened with ?state=<name> */
  test: boolean;
  /** The connection to the server: whether it is there, and what it has to tell the player */
  cloud: Cloud;
}

export function useGame({ search, storage, now, wall, random, cloudApi = null }: GameEnv): Game {
  const [setup] = useState(() => {
    const prepared = testState(new URLSearchParams(search).get('state'));
    if (prepared) return { initial: prepared, saved: false, test: true, loaded: null };
    const local = storage ? loadLocalSave(storage) : null;
    const initial: PrototypeState = local
      ? {
          game: newGame(local.save),
          playedMs: local.playedMs,
          firstPrestigeAfterMs: local.firstPrestigeAfterMs,
        }
      : newPrototype();
    return { initial, saved: storage !== null, test: false, loaded: local };
  });
  const [state, dispatch] = useReducer(prototypeReducer, setup.initial);

  // The autosave and the server read the latest state without restarting their timers
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const { cloud, markOf, push, isDeleted } = useCloud({
    api: setup.test ? null : cloudApi,
    storage,
    latest,
    loaded: setup.loaded,
    dispatch,
  });

  // The game loop
  useEffect(() => {
    let last = now();
    const timer = setInterval(() => {
      const current = now();
      dispatch({ type: 'tick', elapsedMs: current - last, rng: random, at: wall() });
      last = current;
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [now, wall, random]);

  /** Writes the local copy, with what it knows about the cloud */
  const writeCopy = useCallback(
    (current: PrototypeState) => {
      if (!setup.saved || !storage || isDeleted()) return;
      writeLocalSave(storage, {
        save: current.game.save,
        playedMs: current.playedMs,
        firstPrestigeAfterMs: current.firstPrestigeAfterMs,
        cloud: markOf(current.game.save),
      });
    },
    [setup.saved, storage, markOf, isDeleted],
  );

  useEffect(() => {
    if (setup.test) return;
    const save = (keepalive: boolean) => {
      writeCopy(latest.current);
      push({ keepalive });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') save(false);
    };
    // The page is closing: the browser finishes the request after it, which `keepalive` asks for
    const onPageHide = () => save(true);
    const timer = setInterval(() => save(false), AUTOSAVE_MS);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [setup.test, writeCopy, push]);

  // A feed's result comes from the seed saved with the purchase, so the save is written before the result is painted:
  // reloading right after buying cannot roll again (§3.8). The 15 s autosave would leave a window for that. A prestige
  // is sent at once too (§7.3), and neither waits for the timer on the way to the server.
  const feedKey = state.game.save.feed.active
    ? `${state.game.save.feed.active.id}:${state.game.save.feed.active.seed}:${state.game.save.feed.active.endsAt}`
    : null;
  const savedFeed = useRef(feedKey);
  const { prestigeCount } = state.game.save;
  const savedPrestiges = useRef(prestigeCount);
  useLayoutEffect(() => {
    const feedChanged = feedKey !== savedFeed.current;
    const prestiged = prestigeCount !== savedPrestiges.current;
    savedFeed.current = feedKey;
    savedPrestiges.current = prestigeCount;
    // Taking a feed away (it ran out) is not a purchase
    if (!((feedChanged && feedKey !== null) || prestiged) || setup.test) return;
    writeCopy(state);
    // `latest` is only brought up to date after the layout effects, so the state is passed on
    push({ state });
  }, [feedKey, prestigeCount, state, setup.test, writeCopy, push]);

  // "Start over" sends the new game too; otherwise the cloud's game would come back when the page loads (ADR 0003)
  const resetPending = useRef(false);
  useEffect(() => {
    if (!resetPending.current) return;
    resetPending.current = false;
    push();
  }, [state, push]);

  const reset = useCallback(() => {
    if (setup.saved && storage) clearLocalSave(storage);
    resetPending.current = true;
    dispatch({ type: 'reset' });
  }, [setup.saved, storage]);

  return { state, dispatch, reset, saved: setup.saved, test: setup.test, cloud };
}
