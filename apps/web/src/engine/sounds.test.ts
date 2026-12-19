// The sound effects an action calls for (PBI-45).
import { newSave, nextLevelXp, type SaveGame } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { newGame, type GameState } from './game';
import { soundEventsOf } from './sounds';

const game = (save: Partial<SaveGame> = {}, over: Partial<GameState> = {}): GameState => ({
  ...newGame({ ...newSave(), ...save }),
  ...over,
});

describe('soundEventsOf (PBI-45)', () => {
  it('is quiet when nothing changed', () => {
    const g = game();
    expect(soundEventsOf(g, g)).toEqual([]);
    expect(soundEventsOf(g, { ...g, comboFill: 0.5 })).toEqual([]);
  });

  it('clicks, and clicks louder for a critical hit', () => {
    const g = game();
    expect(
      soundEventsOf(g, { ...g, lastManualClick: { eggs: 1, critical: false, double: false } }),
    ).toEqual(['click']);
    expect(
      soundEventsOf(g, { ...g, lastManualClick: { eggs: 3, critical: true, double: false } }),
    ).toEqual(['crit']);
  });

  it('sounds a purchase, a merge, a level up and an achievement', () => {
    const before = game({ xp: nextLevelXp(1) - 1 });
    // An action changes the state it is given, as the reducer does
    const after = {
      ...before,
      save: {
        ...before.save,
        xp: nextLevelXp(1),
        bought: { chicken: 1, clicker: 0 },
        merges: 1,
        achievements: ['first-cluck'],
      },
    };
    expect(soundEventsOf(before, after)).toEqual(['buy', 'merge', 'levelUp', 'achievement']);
  });

  it('sounds a prestige instead of a level up', () => {
    const before = game();
    expect(
      soundEventsOf(before, { ...before, save: { ...before.save, prestigeCount: 1, xp: 1e9 } }),
    ).toEqual(['prestige']);
  });

  it('sounds what a feed did', () => {
    const g = game();
    const fed = (lastFeed: GameState['lastFeed']) => soundEventsOf(g, { ...g, lastFeed });
    expect(fed({ id: 'corn', kind: 'boost', multiplier: 2 })).toEqual(['feedBoost']);
    expect(fed({ id: 'worm', kind: 'nothing' })).toEqual(['feedNothing']);
    expect(fed({ id: 'mystery', kind: 'spared' })).toEqual(['feedNothing']);
    expect(fed({ id: 'mystery', kind: 'death', level: 2 })).toEqual(['feedDeath']);
  });
});

describe('after the review of #105', () => {
  it('plays nothing for a new game on screen: a cloud load, a reset, a login', () => {
    const playing = game(
      { xp: 10 },
      { lastManualClick: { eggs: 1, critical: false, double: false } },
    );
    const loaded = newGame({ ...newSave(), xp: 1e9, merges: 40, achievements: ['first-cluck'] });
    expect(soundEventsOf(playing, loaded)).toEqual([]);
  });

  it('keeps the sound of a prestige, which also starts a new game', () => {
    const before = game({ xp: 1e9 });
    expect(soundEventsOf(before, newGame({ ...newSave(), prestigeCount: 1, xp: 1e9 }))).toEqual([
      'prestige',
    ]);
  });
});
