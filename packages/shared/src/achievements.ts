// Achievements (GDD §6.3, PBI-42): which ones a save has earned, what they pay, and which claims the server can check.
// Pure functions of the save; the events the save does not keep are passed in by the client.
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_REWARD,
  type Achievement,
  type AchievementEvent,
} from './data/achievements.js';
import { playerLevelFromXp } from './progression.js';
import type { SaveGame } from './save.js';

const BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

export function achievementById(id: string): Achievement | undefined {
  return BY_ID.get(id);
}

/** Golden eggs an achievement pays (§6.3) */
export function achievementReward(achievement: Achievement): number {
  return ACHIEVEMENT_REWARD[achievement.difficulty];
}

/** Whether the server can check the condition on the save alone (§6.3); an event is the client's word */
export function isVerifiable(achievement: Achievement): boolean {
  return achievement.condition.kind !== 'event';
}

/**
 * Whether the save meets the condition now. The values only grow (Start over begins a new save), so once met a value
 * condition stays met. An event counts when it is among `events`.
 */
export function conditionMet(
  achievement: Achievement,
  save: SaveGame,
  events: ReadonlySet<AchievementEvent> = new Set(),
): boolean {
  const { condition } = achievement;
  switch (condition.kind) {
    case 'merges':
      return save.merges >= condition.atLeast;
    case 'manualClicks':
      return save.manualClicks >= condition.atLeast;
    case 'prestiges':
      return save.prestigeCount >= condition.atLeast;
    case 'chickenLevel':
      return save.maxChickenLevel >= condition.atLeast;
    case 'playerLevel':
      return playerLevelFromXp(save.xp) >= condition.atLeast;
    case 'event':
      return events.has(condition.event);
  }
}

/**
 * Unlocks every achievement the save now meets and has not got yet, and adds their golden eggs (§6.3). The same save
 * object when nothing new unlocked, so a caller can tell cheaply.
 */
export function unlockAchievements(
  save: SaveGame,
  events: ReadonlySet<AchievementEvent> = new Set(),
): { save: SaveGame; unlocked: Achievement[] } {
  const have = new Set(save.achievements);
  const unlocked = ACHIEVEMENTS.filter((a) => !have.has(a.id) && conditionMet(a, save, events));
  if (unlocked.length === 0) return { save, unlocked };
  return {
    save: {
      ...save,
      achievements: [...save.achievements, ...unlocked.map((a) => a.id)],
      goldenEggs: save.goldenEggs + unlocked.reduce((sum, a) => sum + achievementReward(a), 0),
    },
    unlocked,
  };
}

/**
 * The achievements a save claims that the server can check (§6.3), and those of them whose condition the save does not
 * meet: a claim that cannot be true. Those pay nothing towards the golden-egg ceiling and flag the account
 * (plausibility.ts). An id the game does not know is neither.
 */
export function checkAchievements(save: SaveGame): { checked: string[]; unmet: string[] } {
  const checked = [...new Set(save.achievements)].filter((id) => {
    const achievement = BY_ID.get(id);
    return achievement !== undefined && isVerifiable(achievement);
  });
  return { checked, unmet: checked.filter((id) => !conditionMet(BY_ID.get(id)!, save)) };
}
