import { describe, expect, it } from 'vitest';
import {
  achievementById,
  achievementReward,
  checkAchievements,
  conditionMet,
  isVerifiable,
  unlockAchievements,
} from '../src/achievements.ts';
import { ACHIEVEMENTS, ACHIEVEMENT_REWARD } from '../src/data/achievements.ts';
import { ACHIEVEMENT_REWARDS } from '../src/data/plausibility.ts';
import { checkSave, goldenEggCeiling } from '../src/plausibility.ts';
import { levelRewardsBetweenXp, nextLevelXp } from '../src/progression.ts';
import { MAX_ACHIEVEMENT_IDS, newSave, saveGameSchema } from '../src/save.ts';

const byId = (id: string) => achievementById(id)!;

describe('the list of achievements (GDD §6.3)', () => {
  it('has the 24 achievements, each with a unique id, a name, a condition and a difficulty', () => {
    expect(ACHIEVEMENTS).toHaveLength(24);
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(24);
    for (const a of ACHIEVEMENTS) {
      expect(a.name).not.toBe('');
      expect(a.description).not.toBe('');
      expect(['easy', 'medium', 'hard']).toContain(a.difficulty);
    }
  });

  it('pays 2, 10 or 50 golden eggs by difficulty, 440 for the whole list', () => {
    expect(ACHIEVEMENT_REWARD).toEqual({ easy: 2, medium: 10, hard: 50 });
    const counts = { easy: 0, medium: 0, hard: 0 };
    for (const a of ACHIEVEMENTS) counts[a.difficulty] += 1;
    expect(counts).toEqual({ easy: 10, medium: 7, hard: 7 });
    expect(ACHIEVEMENTS.reduce((sum, a) => sum + achievementReward(a), 0)).toBe(440);
  });

  it('gives the server the reward of every achievement by id', () => {
    expect(Object.keys(ACHIEVEMENT_REWARDS)).toHaveLength(24);
    expect(ACHIEVEMENT_REWARDS['queen-of-the-coop']).toBe(50);
    expect(ACHIEVEMENT_REWARDS['first-cluck']).toBe(2);
  });

  it('has the in-game names of the design doc', () => {
    expect(ACHIEVEMENTS.map((a) => a.name)).toEqual(
      expect.arrayContaining([
        'First Cluck',
        'Full Throttle',
        'Fowl Luck',
        "It's Official",
        'Good Neighbor',
      ]),
    );
  });

  it('checks on the server what the save keeps, and trusts the client for one-off events', () => {
    const checkable = ACHIEVEMENTS.filter(isVerifiable).map((a) => a.id);
    expect(checkable).toHaveLength(14);
    expect(checkable).toContain('merge-master');
    expect(checkable).not.toContain('double-yolk');
  });
});

describe('conditionMet', () => {
  it.each([
    ['first-cluck', { merges: 1 }, { merges: 0 }],
    ['merge-master', { merges: 1000 }, { merges: 999 }],
    ['finger-warm-up', { manualClicks: 1000 }, { manualClicks: 999 }],
    ['hatched-again', { prestigeCount: 1 }, { prestigeCount: 0 }],
    ['pride-of-the-coop', { maxChickenLevel: 6 }, { maxChickenLevel: 5 }],
    ['seasoned-farmer', { xp: nextLevelXp(9) }, { xp: nextLevelXp(9) - 1 }],
  ] as const)('%s needs its value', (id, met, short) => {
    expect(conditionMet(byId(id), { ...newSave(), ...met })).toBe(true);
    expect(conditionMet(byId(id), { ...newSave(), ...short })).toBe(false);
  });

  it('counts an event only when it is reported', () => {
    expect(conditionMet(byId('double-yolk'), newSave())).toBe(false);
    expect(conditionMet(byId('double-yolk'), newSave(), new Set(['critAndDouble']))).toBe(true);
    expect(conditionMet(byId('double-yolk'), newSave(), new Set(['jackpot']))).toBe(false);
  });
});

describe('unlockAchievements', () => {
  it('returns the same save when nothing new is met', () => {
    const save = newSave();
    expect(unlockAchievements(save)).toEqual({ save, unlocked: [] });
    expect(unlockAchievements(save).save).toBe(save);
  });

  it('unlocks what the save meets, once, and adds its golden eggs', () => {
    const save = { ...newSave(), merges: 120, goldenEggs: 5 };
    const first = unlockAchievements(save);
    expect(first.unlocked.map((a) => a.id)).toEqual(['first-cluck', 'three-of-a-kind']);
    expect(first.save.achievements).toEqual(['first-cluck', 'three-of-a-kind']);
    expect(first.save.goldenEggs).toBe(5 + 2 + 2);
    const again = unlockAchievements(first.save);
    expect(again.unlocked).toEqual([]);
    expect(again.save).toBe(first.save);
  });

  it('unlocks an event achievement when the event is reported', () => {
    const { save, unlocked } = unlockAchievements(newSave(), new Set(['jackpot', 'registered']));
    expect(unlocked.map((a) => a.id)).toEqual(['jackpot', 'its-official']);
    expect(save.goldenEggs).toBe(12);
  });

  it('keeps ids it does not know (a newer version of the game)', () => {
    const { save } = unlockAchievements({ ...newSave(), achievements: ['future'], merges: 1 });
    expect(save.achievements).toEqual(['future', 'first-cluck']);
  });
});

describe('the server checks the achievements (PBI-42 AC 3)', () => {
  it('finds the claims the save cannot back, and leaves events and unknown ids alone', () => {
    const save = {
      ...newSave(),
      merges: 5,
      achievements: ['first-cluck', 'merge-master', 'double-yolk', 'future', 'merge-master'],
    };
    expect(checkAchievements(save)).toEqual({
      checked: ['first-cluck', 'merge-master'],
      unmet: ['merge-master'],
    });
  });

  it('pays the golden eggs of the met achievements only towards the ceiling', () => {
    const honest = { ...newSave(), merges: 1, achievements: ['first-cluck', 'double-yolk'] };
    expect(goldenEggCeiling(honest)).toBe(2 + 2);
    const claimed = { ...honest, achievements: [...honest.achievements, 'queen-of-the-coop'] };
    expect(goldenEggCeiling(claimed)).toBe(2 + 2);
  });

  it('does not flag an honest unlock, and flags an achievement the save cannot back', () => {
    const before = { ...newSave(), xp: 100 };
    const unlocked = unlockAchievements(
      { ...before, xp: 200, merges: 1 },
      new Set(['critAndDouble']),
    ).save;
    expect(checkSave(before, unlocked, 15)).toEqual([]);
    const cheat = { ...unlocked, achievements: [...unlocked.achievements, 'endless-coop'] };
    expect(checkSave(before, cheat, 15)).toEqual([
      { kind: 'achievements', claimed: 2, allowed: 1 },
    ]);
    // Its golden eggs on top are a golden-egg finding too
    const paid = { ...cheat, goldenEggs: cheat.goldenEggs + 50 };
    expect(checkSave(before, paid, 15).map((f) => f.kind)).toEqual(['golden-eggs', 'achievements']);
    expect(levelRewardsBetweenXp(0, 200)).toBe(0);
  });
});

describe('the achievements of a save (review of #103)', () => {
  it('holds at most MAX_ACHIEVEMENT_IDS short ids', () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`);
    expect(
      saveGameSchema.safeParse({ ...newSave(), achievements: ids(MAX_ACHIEVEMENT_IDS) }).success,
    ).toBe(true);
    expect(
      saveGameSchema.safeParse({ ...newSave(), achievements: ids(MAX_ACHIEVEMENT_IDS + 1) })
        .success,
    ).toBe(false);
    expect(saveGameSchema.safeParse({ ...newSave(), achievements: ['x'.repeat(65)] }).success).toBe(
      false,
    );
  });
});
