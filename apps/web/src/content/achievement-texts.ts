// In-game words of the achievements (GDD §6.3, PBI-42). Names and conditions are in the data file of packages/shared.
import { ACHIEVEMENTS, type AchievementCategory } from '@chicken-farm/shared';

export const ACHIEVEMENTS_TITLE = 'Achievements';
export const ACHIEVEMENT_TOAST_TITLE = 'Achievement!';
export const ACHIEVEMENTS_LOCKED = 'Locked';
export const achievementsUnlocked = (count: number) =>
  `${count} of ${ACHIEVEMENTS.length} unlocked`;
/** The toast when several unlock at once */
export const achievementsAtOnce = (count: number) => `${count} achievements unlocked`;
export const achievementRewardText = (goldenEggs: number) =>
  `+${goldenEggs} golden egg${goldenEggs === 1 ? '' : 's'}`;
export const DIFFICULTY_NAMES = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const;

/**
 * The icon of each category in the kit's icons_9x9.png strip (kit/windows/windows.css): 9 category icons in the badge
 * frame of the difficulty instead of 24 badges (Design/06-ui/windows/README.md)
 */
export const CATEGORY_ICON: Readonly<Record<AchievementCategory, number>> = {
  progress: 21,
  merge: 26,
  click: 24,
  clicker: 16,
  prestige: 6,
  feed: 11,
  level: 4,
  offline: 0,
  social: 12,
};
/** The golden egg of the kit's strip, next to a reward */
export const GOLDEN_EGG_ICON = 18;
