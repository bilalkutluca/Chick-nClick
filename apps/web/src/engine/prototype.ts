import type {
  AchievementEvent,
  FeedId,
  Rng,
  SaveGame,
  UnitKind,
  UpgradeId,
} from '@chicken-farm/shared';
import { buyCosmetic, equipCosmetic } from '@chicken-farm/shared';
import {
  MAX_ROLLED_TICK_MS,
  buyUnit,
  buyMaxUnits,
  buyFeed,
  buyUpgradeTier,
  changeSettings,
  clickCoop,
  dismissAchievement,
  feedFactor,
  mergeInto,
  newGame,
  prestigeNow,
  tick,
  withAchievements,
  type GameState,
} from './game';
import { markHint, withHintsDone, type HintId } from './hints';

export interface PrototypeState {
  game: GameState;
  /** Milliseconds of active play; a frozen or sleeping tab does not count */
  playedMs: number;
  /** playedMs at the first prestige, null before it */
  firstPrestigeAfterMs: number | null;
}

export type PrototypeAction =
  // `at` is the wall clock (epoch ms) of the feeds; without it no feed counts
  | { type: 'click'; now: number; rolls: readonly [number, number]; at?: number }
  // `kind` defaults to chickens; `rng` decides the chances of 2 units from a purchase or a merge (§4.1), none without
  | { type: 'buy'; kind?: UnitKind; rng?: Rng }
  | { type: 'buyMax'; kind?: UnitKind; rng?: Rng }
  | { type: 'merge'; level: number; kind?: UnitKind; rng?: Rng }
  | { type: 'prestige' }
  | { type: 'upgrade'; id: UpgradeId; rng?: Rng }
  | { type: 'buyCosmetic'; id: string }
  | { type: 'equipCosmetic'; id: string | null }
  // The seed is saved with the purchase and decides the result (§3.8)
  | { type: 'buyFeed'; id: FeedId; seed: number; at: number }
  | { type: 'tick'; elapsedMs: number; rng: Rng; at?: number }
  // The save of the cloud replaces the game on this device (ADR 0003); the playtest numbers of this device stay
  | { type: 'load'; save: SaveGame }
  | { type: 'reset' }
  // Something outside the game that unlocks an achievement: the account saved, a first friend, a full offline return
  | { type: 'achieve'; event: AchievementEvent }
  // The switches of the settings menu (PBI-43)
  | { type: 'settings'; settings: Partial<SaveGame['settings']> }
  // A hint the screen showed and the player answered: the Clickers tab opened, the golden-egg window closed (PBI-44)
  | { type: 'hintSeen'; id: HintId }
  // The achievement toast showed the `shown` oldest unlocked achievements (1 without it)
  | { type: 'dismissAchievement'; shown?: number };

export function newPrototype(game: GameState = newGame()): PrototypeState {
  return { game, playedMs: 0, firstPrestigeAfterMs: null };
}

/**
 * Applies a game action, with the achievements it unlocked (§6.3), and keeps the same state object when nothing
 * changed.
 */
function withGame(state: PrototypeState, game: GameState): PrototypeState {
  const next = withHintsDone(state.game, withAchievements(state.game, game));
  return next === state.game ? state : { ...state, game: next };
}

export function prototypeReducer(state: PrototypeState, action: PrototypeAction): PrototypeState {
  switch (action.type) {
    case 'click': {
      let index = 0;
      const feed = action.at === undefined ? 1 : feedFactor(state.game.save, action.at);
      return withGame(
        state,
        clickCoop(state.game, action.now, () => action.rolls[index++]!, feed),
      );
    }
    case 'buy':
      return withGame(state, buyUnit(state.game, action.kind, action.rng));
    case 'buyMax':
      return withGame(state, buyMaxUnits(state.game, action.kind, action.rng));
    case 'merge':
      return withGame(state, mergeInto(state.game, action.level, action.kind, action.rng));
    case 'upgrade':
      return withGame(state, buyUpgradeTier(state.game, action.id, action.rng));
    case 'buyCosmetic':
    case 'equipCosmetic': {
      const save =
        action.type === 'buyCosmetic'
          ? buyCosmetic(state.game.save, action.id)
          : equipCosmetic(state.game.save, action.id);
      return save === state.game.save ? state : { ...state, game: { ...state.game, save } };
    }
    case 'buyFeed':
      return withGame(state, buyFeed(state.game, action.id, action.seed, action.at));
    case 'prestige': {
      const game = prestigeNow(state.game);
      if (game === state.game) return state;
      return {
        ...state,
        game: withAchievements(state.game, game),
        firstPrestigeAfterMs: state.firstPrestigeAfterMs ?? state.playedMs,
      };
    }
    case 'tick': {
      const game = withAchievements(
        state.game,
        tick(state.game, action.elapsedMs, action.rng, action.at ?? null),
      );
      const active = action.elapsedMs > 0 && action.elapsedMs <= MAX_ROLLED_TICK_MS;
      return { ...state, game, playedMs: state.playedMs + (active ? action.elapsedMs : 0) };
    }
    case 'load':
      // The cloud's save as it is: changing it here would make it look like a new game to send back (ADR 0003). What
      // it has earned and does not list yet unlocks with the next tick.
      return { ...state, game: newGame(action.save) };
    case 'reset':
      return newPrototype();
    case 'achieve': {
      const game = withAchievements(state.game, state.game, [action.event]);
      return game === state.game ? state : { ...state, game };
    }
    case 'hintSeen':
      return withGame(state, markHint(state.game, action.id));
    case 'settings':
      return withGame(state, changeSettings(state.game, action.settings));
    case 'dismissAchievement':
      return withGame(state, dismissAchievement(state.game, action.shown));
  }
}
