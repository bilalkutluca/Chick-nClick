// The 24 achievements of GDD §6.3 (PBI-42). The list is data: an achievement is added here without changing code.
// Names and conditions are the in-game words (English); the reward comes from the difficulty.

export type AchievementDifficulty = 'easy' | 'medium' | 'hard';

/** Golden eggs an achievement pays, by difficulty (§6.3: easy 2, medium 10, hard 50; 440 for the whole list) */
export const ACHIEVEMENT_REWARD: Readonly<Record<AchievementDifficulty, number>> = {
  easy: 2,
  medium: 10,
  hard: 50,
};

/**
 * Something that happens once, which the save does not keep: the client reports it and the server trusts it (§6.3,
 * "Tek bir anlık olaya bağlı başarımlar"); its worst effect is the 440 golden eggs of the whole list.
 */
export type AchievementEvent =
  | 'fullHouse'
  | 'comboFull'
  | 'critAndDouble'
  | 'firstClicker'
  | 'clickerLevel5'
  | 'jackpot'
  | 'fowlLuck'
  | 'sleepyhead'
  | 'registered'
  | 'firstFriend';

/**
 * When an achievement unlocks. The first four read values the save keeps, so the server checks them itself (§6.3);
 * `event` is reported by the client.
 */
export type AchievementCondition =
  | { kind: 'merges'; atLeast: number }
  | { kind: 'manualClicks'; atLeast: number }
  | { kind: 'prestiges'; atLeast: number }
  | { kind: 'chickenLevel'; atLeast: number }
  | { kind: 'playerLevel'; atLeast: number }
  | { kind: 'event'; event: AchievementEvent };

export type AchievementCategory =
  'progress' | 'merge' | 'click' | 'clicker' | 'prestige' | 'feed' | 'level' | 'offline' | 'social';

export interface Achievement {
  id: string;
  name: string;
  /** What to do, as the list shows it */
  description: string;
  category: AchievementCategory;
  difficulty: AchievementDifficulty;
  condition: AchievementCondition;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  {
    id: 'first-cluck',
    name: 'First Cluck',
    description: 'Make your first merge',
    category: 'progress',
    difficulty: 'easy',
    condition: { kind: 'merges', atLeast: 1 },
  },
  {
    id: 'spring-chicken',
    name: 'Spring Chicken',
    description: 'Reach a Level 4 chicken',
    category: 'progress',
    difficulty: 'easy',
    condition: { kind: 'chickenLevel', atLeast: 4 },
  },
  {
    id: 'pride-of-the-coop',
    name: 'Pride of the Coop',
    description: 'Reach a Level 6 chicken',
    category: 'progress',
    difficulty: 'medium',
    condition: { kind: 'chickenLevel', atLeast: 6 },
  },
  {
    id: 'golden-feather',
    name: 'Golden Feather',
    description: 'Reach a Level 8 chicken',
    category: 'progress',
    difficulty: 'hard',
    condition: { kind: 'chickenLevel', atLeast: 8 },
  },
  {
    id: 'queen-of-the-coop',
    name: 'Queen of the Coop',
    description: 'Reach a Level 10 chicken',
    category: 'progress',
    difficulty: 'hard',
    condition: { kind: 'chickenLevel', atLeast: 10 },
  },
  {
    id: 'full-house',
    name: 'Full House',
    description: 'Fill the coop with chickens for the first time',
    category: 'progress',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'fullHouse' },
  },
  {
    id: 'three-of-a-kind',
    name: 'Three of a Kind',
    description: 'Make 100 merges in total',
    category: 'merge',
    difficulty: 'easy',
    condition: { kind: 'merges', atLeast: 100 },
  },
  {
    id: 'merge-master',
    name: 'Merge Master',
    description: 'Make 1,000 merges in total',
    category: 'merge',
    difficulty: 'medium',
    condition: { kind: 'merges', atLeast: 1000 },
  },
  {
    id: 'finger-warm-up',
    name: 'Finger Warm-Up',
    description: 'Tap the coop 1,000 times',
    category: 'click',
    difficulty: 'easy',
    condition: { kind: 'manualClicks', atLeast: 1000 },
  },
  {
    id: 'knock-knock',
    name: 'Knock Knock',
    description: 'Tap the coop 100,000 times',
    category: 'click',
    difficulty: 'hard',
    condition: { kind: 'manualClicks', atLeast: 100_000 },
  },
  {
    id: 'full-throttle',
    name: 'Full Throttle',
    description: 'Fill the combo bar to the top',
    category: 'click',
    difficulty: 'medium',
    condition: { kind: 'event', event: 'comboFull' },
  },
  {
    id: 'double-yolk',
    name: 'Double Yolk',
    description: 'Get a critical hit and a double click on the same tap',
    category: 'click',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'critAndDouble' },
  },
  {
    id: 'helping-hands',
    name: 'Helping Hands',
    description: 'Buy your first auto-clicker',
    category: 'clicker',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'firstClicker' },
  },
  {
    id: 'clicking-machine',
    name: 'Clicking Machine',
    description: 'Reach a Level 5 auto-clicker',
    category: 'clicker',
    difficulty: 'hard',
    condition: { kind: 'event', event: 'clickerLevel5' },
  },
  {
    id: 'hatched-again',
    name: 'Hatched Again',
    description: 'Prestige for the first time',
    category: 'prestige',
    difficulty: 'medium',
    condition: { kind: 'prestiges', atLeast: 1 },
  },
  {
    id: 'again-and-again',
    name: 'Again and Again',
    description: 'Prestige 5 times',
    category: 'prestige',
    difficulty: 'hard',
    condition: { kind: 'prestiges', atLeast: 5 },
  },
  {
    id: 'endless-coop',
    name: 'Endless Coop',
    description: 'Prestige 10 times',
    category: 'prestige',
    difficulty: 'hard',
    condition: { kind: 'prestiges', atLeast: 10 },
  },
  {
    id: 'jackpot',
    name: 'Jackpot',
    description: 'Win 10x from the Mystery Feed',
    category: 'feed',
    difficulty: 'medium',
    condition: { kind: 'event', event: 'jackpot' },
  },
  {
    id: 'fowl-luck',
    name: 'Fowl Luck',
    description: 'Lose a chicken to the Mystery Feed',
    category: 'feed',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'fowlLuck' },
  },
  {
    id: 'seasoned-farmer',
    name: 'Seasoned Farmer',
    description: 'Reach player level 10',
    category: 'level',
    difficulty: 'medium',
    condition: { kind: 'playerLevel', atLeast: 10 },
  },
  {
    id: 'farm-legend',
    name: 'Farm Legend',
    description: 'Reach player level 20',
    category: 'level',
    difficulty: 'hard',
    condition: { kind: 'playerLevel', atLeast: 20 },
  },
  {
    id: 'sleepyhead',
    name: 'Sleepyhead',
    description: 'Come back after the whole offline time limit',
    category: 'offline',
    difficulty: 'medium',
    condition: { kind: 'event', event: 'sleepyhead' },
  },
  {
    id: 'its-official',
    name: "It's Official",
    description: 'Save your guest account',
    category: 'social',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'registered' },
  },
  {
    id: 'good-neighbor',
    name: 'Good Neighbor',
    description: 'Add your first friend',
    category: 'social',
    difficulty: 'easy',
    condition: { kind: 'event', event: 'firstFriend' },
  },
];
