// Achievements in the game engine (PBI-42, GDD §6.3): the events an action leads to, the toast queue and the reducer.
import { newSave, slotCount, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import {
  achievementEventsOf,
  dismissAchievement,
  newGame,
  offlineLimitSeconds,
  withAchievements,
  type GameState,
} from './game';
import { newPrototype, prototypeReducer } from './prototype';

const game = (save: Partial<SaveGame> = {}, over: Partial<GameState> = {}): GameState => ({
  ...newGame({ ...newSave(), ...save }),
  ...over,
});

describe('achievementEventsOf', () => {
  it('reads nothing from a new game', () => {
    const g = game();
    expect(achievementEventsOf(g, g)).toEqual([]);
  });

  it('reads the one-off events from the state after the action', () => {
    const before = game();
    const full = newSave().units.chicken.with(0, slotCount('chicken'));
    const after = game(
      {
        units: { chicken: full, clicker: newSave().units.clicker.with(0, 1) },
        runMaxLevel: { chicken: 1, clicker: 5 },
      },
      {
        comboFill: 1,
        lastManualClick: { eggs: 4, critical: true, double: true },
        lastFeed: { id: 'mystery', kind: 'boost', multiplier: 10 },
      },
    );
    expect(achievementEventsOf(before, after)).toEqual([
      'fullHouse',
      'comboFull',
      'critAndDouble',
      'firstClicker',
      'clickerLevel5',
      'jackpot',
    ]);
  });

  it('counts a click and a feed only when they are new, and a lost chicken as Fowl Luck', () => {
    const click = { eggs: 4, critical: true, double: true };
    const feed = { id: 'mystery' as const, kind: 'death' as const, level: 2 };
    const before = game({}, { lastManualClick: click, lastFeed: feed });
    expect(achievementEventsOf(before, before)).toEqual([]);
    expect(achievementEventsOf(game(), before)).toEqual(['critAndDouble', 'fowlLuck']);
    const small = game({}, { lastFeed: { id: 'worm', kind: 'boost', multiplier: 4 } });
    expect(achievementEventsOf(game(), small)).toEqual([]);
  });
});

describe('withAchievements', () => {
  it('returns the same state when nothing happened', () => {
    const g = game({ merges: 5 });
    expect(withAchievements(g, g)).toBe(g);
  });

  it('unlocks what the state earned, pays it and queues it for the toast', () => {
    const before = game();
    const after = game({ merges: 1 });
    const next = withAchievements(before, after);
    expect(next.save.achievements).toEqual(['first-cluck']);
    expect(next.save.goldenEggs).toBe(2);
    expect(next.achievementsUnlocked).toEqual(['first-cluck']);
    // Once only
    expect(withAchievements(next, { ...next, comboAt: 1 }).achievementsUnlocked).toEqual([
      'first-cluck',
    ]);
  });

  it('takes the events reported from outside the game', () => {
    const g = game();
    expect(withAchievements(g, g, ['registered']).save.achievements).toEqual(['its-official']);
  });

  it('shows the toasts one after the other', () => {
    const g = game({}, { achievementsUnlocked: ['first-cluck', 'jackpot'] });
    expect(dismissAchievement(g).achievementsUnlocked).toEqual(['jackpot']);
    const empty = game();
    expect(dismissAchievement(empty)).toBe(empty);
  });

  it('knows the offline limit of the upgrades, for Sleepyhead', () => {
    expect(offlineLimitSeconds(newSave())).toBe(4 * 3600);
    expect(offlineLimitSeconds({ ...newSave(), upgrades: { offlineLimit: 2 } })).toBe(6 * 3600);
  });
});

describe('the reducer and achievements', () => {
  it('unlocks after an action, and dismisses the toast', () => {
    let state = newPrototype(newGame({ ...newSave(), eggs: 1e6 }));
    // Three Level 1 chickens merge into a Level 2: First Cluck
    state = prototypeReducer(state, { type: 'buy' });
    state = prototypeReducer(state, { type: 'buy' });
    state = prototypeReducer(state, { type: 'merge', level: 2 });
    expect(state.game.achievementsUnlocked).toEqual(['first-cluck']);
    state = prototypeReducer(state, { type: 'dismissAchievement' });
    expect(state.game.achievementsUnlocked).toEqual([]);
    expect(state.game.save.achievements).toEqual(['first-cluck']);
  });

  it('unlocks a reported event once', () => {
    const start = newPrototype();
    const once = prototypeReducer(start, { type: 'achieve', event: 'firstFriend' });
    expect(once.game.save.achievements).toEqual(['good-neighbor']);
    expect(prototypeReducer(once, { type: 'achieve', event: 'firstFriend' })).toBe(once);
  });

  it('pays Hatched Again with the first prestige', () => {
    const save = {
      ...newSave(),
      xp: 1e9,
      runMaxLevel: { chicken: 6, clicker: 0 },
      maxChickenLevel: 6,
    };
    const state = prototypeReducer(newPrototype(newGame(save)), { type: 'prestige' });
    expect(state.game.save.achievements).toContain('hatched-again');
  });

  it('loads a cloud save as it is', () => {
    const cloud = { ...newSave(), merges: 50 };
    const state = prototypeReducer(newPrototype(), { type: 'load', save: cloud });
    expect(state.game.save).toEqual(cloud);
    // The next tick unlocks what it has earned
    const ticked = prototypeReducer(state, { type: 'tick', elapsedMs: 250, rng: () => 0.5 });
    expect(ticked.game.save.achievements).toEqual(['first-cluck']);
  });
});

describe('after the review of #103', () => {
  it('counts a 10x boost as Jackpot only from the Mystery Feed', () => {
    const corn = game({}, { lastFeed: { id: 'corn', kind: 'boost', multiplier: 10 } });
    expect(achievementEventsOf(game(), corn)).toEqual([]);
  });

  it('takes several toasts away at once when one toast showed them all', () => {
    const g = game({}, { achievementsUnlocked: ['first-cluck', 'jackpot', 'fowl-luck'] });
    expect(dismissAchievement(g, 3).achievementsUnlocked).toEqual([]);
    expect(dismissAchievement(g, 0)).toBe(g);
    const state = prototypeReducer(newPrototype(g), { type: 'dismissAchievement', shown: 2 });
    expect(state.game.achievementsUnlocked).toEqual(['fowl-luck']);
  });
});

describe('the settings (PBI-43)', () => {
  it('stores a switch in the save, and keeps the same state when nothing changes', () => {
    const start = newPrototype();
    const off = prototypeReducer(start, { type: 'settings', settings: { music: false } });
    expect(off.game.save.settings).toEqual({ sound: true, music: false, hints: true });
    expect(prototypeReducer(off, { type: 'settings', settings: { music: false } })).toBe(off);
  });
});
