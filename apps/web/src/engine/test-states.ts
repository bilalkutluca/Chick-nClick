// Prepared states for the manual test cases in docs/tests/cases (PBI-06, PBI-10, PBI-12, PBI-13, PBI-14, PBI-16,
// PBI-17, PBI-18, PBI-19, PBI-20, PBI-21),
// opened with ?state=<name>:
// reaching them by playing would take far too long for a test run. They are never saved.

import {
  BALANCE,
  BASE_UPGRADE_IDS,
  UPGRADES,
  UPGRADE_IDS,
  COSMETICS,
  gainXp,
  newPlayerProgress,
  newSave,
  nextLevelXp,
  unitPrice,
  type SaveGame,
} from '@chicken-farm/shared';
import { buyPrice, newGame, withAchievements } from './game';
import type { HintId } from './hints';
import { newPrototype, type PrototypeState } from './prototype';

/** A save with the given chickens per level and the given XP. */
function withChickens(levels: Record<number, number>, xp: number): SaveGame {
  const save = newSave();
  const chicken = save.units.chicken.map((_, i) => levels[i + 1] ?? 0);
  const top = Math.max(...Object.keys(levels).map(Number));
  // A Level L chicken took 3^(L−1) Level 1 purchases; the round's own first chicken was free
  const bought = chicken.reduce((sum, n, i) => sum + n * BALANCE.mergeInputCount ** i, 0) - 1;
  return {
    ...save,
    units: { ...save.units, chicken },
    bought: { ...save.bought, chicken: bought },
    runMaxLevel: { ...save.runMaxLevel, chicken: top },
    maxChickenLevel: top,
    xp,
    // Golden eggs as if the XP had been earned by playing (§5.1)
    goldenEggs: gainXp(newPlayerProgress(), xp).goldenEggs,
  };
}

/** A new save with the given auto-clickers per level, as if every Level 1 clicker had been bought. */
function withClickers(levels: Record<number, number>): SaveGame {
  const save = newSave();
  const clicker = save.units.clicker.map((_, i) => levels[i + 1] ?? 0);
  const bought = clicker.reduce((sum, n, i) => sum + n * BALANCE.mergeInputCount ** i, 0);
  const top = Math.max(...Object.keys(levels).map(Number));
  return {
    ...save,
    units: { ...save.units, clicker },
    bought: { ...save.bought, clicker: bought },
    runMaxLevel: { ...save.runMaxLevel, clicker: top },
  };
}

/**
 * A prepared state lists the achievements it already meets, without their golden eggs, so the first action does not
 * pay rewards into the numbers its test cases check (PBI-42).
 */
function withMetAchievements(save: SaveGame): SaveGame {
  const game = newGame(save);
  const listed = withAchievements(newGame(), game).save.achievements;
  return { ...save, achievements: [...listed] };
}

/** The hints of a first game (PBI-44); a prepared state is past them, so none covers the case it prepares */
const ALL_HINTS: readonly HintId[] = [
  'tap-coop',
  'buy-chicken',
  'first-merge',
  'clickers-tab',
  'golden-eggs',
];

const state = (save: SaveGame): PrototypeState =>
  newPrototype(newGame({ ...withMetAchievements(save), hintsShown: [...ALL_HINTS] }));

export const TEST_STATES: Readonly<Record<string, () => PrototypeState>> = {
  /** Disposable UI fixtures for #538; prepared states never save or touch an account. */
  'late-upgrades': () =>
    state({
      ...newSave(),
      xp: 1e24,
      goldenEggs: UPGRADES.lateManualCritMultiplier.baseCost * 3,
      upgrades: Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
    }),
  'late-upgrades-locked': () =>
    state({
      ...newSave(),
      goldenEggs: UPGRADES.lateManualCritMultiplier.baseCost,
      upgrades: {
        ...Object.fromEntries(BASE_UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
        offlineLimit: UPGRADES.offlineLimit.maxTier - 1,
      },
    }),

  /**
   * The first moments of a game for the hints of PBI-44 and their test cases: 3 Level 1 chickens to merge, eggs
   * for a chicken and an auto-clicker, and the first golden eggs of level 2, with no hint shown yet
   */
  hints: () =>
    newPrototype(
      newGame({
        ...withChickens({ 1: 3 }, 1_000),
        eggs: 50,
        goldenEggs: 2,
        bought: { chicken: 0, clicker: 0 },
      }),
    ),
  /** 49 Level 1 chickens and exactly the eggs for the 50th (TC-06-05) */
  'coop-49': () => {
    const save = withChickens({ 1: 49 }, 0);
    return state({ ...save, eggs: buyPrice(save) });
  },
  /** 8 Level 5 chickens and XP = E_min, so the first prestige gives 10 points (TC-06-11, -12, -13) */
  'level-5': () => state(withChickens({ 5: 8 }, BALANCE.prestigeEMin)),
  /** 8 Level 5 chickens and no XP, so prestige gives 0 points (TC-06-17) */
  'level-5-no-xp': () => state(withChickens({ 5: 8 }, 0)),
  /** 2 Level 9 and 3 Level 8 chickens, one step from Level 10 (TC-06-09) */
  'level-9': () => state(withChickens({ 8: 3, 9: 2 }, BALANCE.prestigeEMin)),
  /**
   * Big amounts for docs/tests/cases/PBI-10-big-number-display.md (TC-10-10, -12, -15): a Level 10 chicken, eggs
   * two clicks below 1Qa (10^15) and XP past Dc, so the prestige gives about 1.4Qa points.
   */
  'big-numbers': () => {
    const save = withChickens({ 10: 1 }, 1.23e36);
    return state({ ...save, eggs: 1e15 - 300_000 });
  },
  /** A new round with 1,103 eggs: the first 7 chickens cost 749, the 8th 355, so Max buys 7 (TC-13-02, -03) */
  'chicken-shop': () => state({ ...newSave(), eggs: 1_103 }),
  /** A new round with 999 XP, one short of player level 2 (TC-16-02) */
  'xp-999': () => state({ ...newSave(), xp: 999 }),
  /**
   * One Level 5 auto-clicker and 4,092 golden eggs: all 10 tiers of Clicker interval (TC-17-05). It starts at player
   * level 3 (3,000 XP), so the clicks of the case do not reach level 4 (9,000 XP) and pay no golden eggs.
   */
  'clicker-upgrades': () => state({ ...withClickers({ 5: 1 }), xp: 3_000, goldenEggs: 4_092 }),
  /** 24 Level 1 auto-clickers and exactly the eggs for the 25th (TC-14-04) */
  'clickers-24': () => {
    const save = withClickers({ 1: 24 });
    return state({ ...save, eggs: buyPrice(save, 'clicker') });
  },
  /** 3 auto-clickers of each Level 1–4, so every clicker merge can be pressed once (TC-14-05) */
  'clicker-levels': () => state(withClickers({ 1: 3, 2: 3, 3: 3, 4: 3 })),
  /**
   * 5 Level 2 chickens, so T = 20 and a tap shows the combo in whole eggs (21 on an empty bar, 40 on a full one), and
   * player level 11: 2,046 golden eggs, exactly the 10 tiers of Combo cap (TC-12-02 to -05)
   */
  combo: () => state(withChickens({ 2: 5 }, nextLevelXp(10))),
  /**
   * A new round with 1,103 eggs (as `chicken-shop`) and Chicken Auto-Merge: Max buys 7, which merge on the way into 2
   * Level 1 and 2 Level 2 chickens (TC-18-02, -03)
   */
  'auto-merge-shop': () => state({ ...newSave(), eggs: 1_103, upgrades: { chickenAutoMerge: 1 } }),
  /**
   * Chicken Auto-Merge, 2 chickens of each Level 1–9 and 31 of Level 10: 49 of 50 places, and exactly the eggs for 5
   * purchases (TC-18-04)
   */
  'auto-merge-full': () => {
    const save = withChickens({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2, 7: 2, 8: 2, 9: 2, 10: 31 }, 0);
    const eggs = [0, 1, 2, 3, 4].reduce(
      (sum, k) => sum + unitPrice(BALANCE.chicken.priceBase, save.bought.chicken + k),
      0,
    );
    return state({ ...save, eggs, upgrades: { chickenAutoMerge: 1 } });
  },
  /**
   * 3 auto-clickers of each Level 1–4 and 4,094 golden eggs (XP = E_min, as `level-5`): enough for Clicker Auto-Merge
   * (4,000) once, so the clickers chain into one of each Level 2–5 (TC-18-01, -05)
   */
  'auto-merge-clickers': () => {
    const xp = BALANCE.prestigeEMin;
    return state({
      ...withClickers({ 1: 3, 2: 3, 3: 3, 4: 3 }),
      xp,
      goldenEggs: gainXp(newPlayerProgress(), xp).goldenEggs,
    });
  },
  /**
   * Everything prestige resets and keeps (TC-20-07): 3 Level 1 and 2 Level 6 chickens (T = 2,051), 3 Level 1 and 1
   * Level 2 auto-clickers, 5,000 eggs, one tier of Critical Hit chance, 4,092 golden eggs and XP = E_min (player
   * level 12, 10 points to take)
   */
  'prestige-reset': () => {
    const chickens = withChickens({ 1: 3, 6: 2 }, BALANCE.prestigeEMin);
    const clickers = withClickers({ 1: 3, 2: 1 });
    return state({
      ...chickens,
      units: { ...chickens.units, clicker: clickers.units.clicker },
      bought: { ...chickens.bought, clicker: clickers.bought.clicker },
      runMaxLevel: { ...chickens.runMaxLevel, clicker: 2 },
      eggs: 5_000,
      upgrades: { manualCritChance: 1 },
      // The 2 golden eggs of that tier are spent
      goldenEggs: chickens.goldenEggs - 2,
    });
  },
  /**
   * A second prestige (TC-20-06): one Level 6 chicken, 10 points already taken (×1.75) and 4 times E_min of XP, so
   * ⌊10 × √4⌋ = 20 points in all and 10 new ones
   */
  'prestige-twice': () => {
    const save = withChickens({ 6: 1 }, 4 * BALANCE.prestigeEMin);
    return state({ ...save, prestigePointsTaken: 10, prestigeCount: 1 });
  },
  /**
   * Feeds with enough eggs and a death that matters (TC-21-06, -08): 3 Level 1 chickens and 1 Level 6 (T = 1,027), 5M
   * eggs (Corn 102.7K, Worm 410.8K, Mystery Feed 1M) and XP = E_min, so a prestige is possible. With 4 chickens the
   * second draw of a death picks the Level 6 one from 0.75 on.
   */
  feeds: () => state({ ...withChickens({ 1: 3, 6: 1 }, BALANCE.prestigeEMin), eggs: 5_000_000 }),
  /**
   * A new round with 1,103 eggs (as `chicken-shop`) and the last tier of every 2-for-1 upgrade: 20% for a purchase,
   * 10% for a merge, chickens and clickers (TC-19-01 to -04). Max buys 7 chickens here.
   */
  'double-chances': () =>
    state({
      ...newSave(),
      eggs: 1_103,
      upgrades: {
        chickenDoubleBuy: 10,
        clickerDoubleBuy: 10,
        chickenDoubleMerge: 10,
        clickerDoubleMerge: 10,
      },
    }),
  /**
   * 45 Level 1 chickens, the last tier of the 2-for-1 chance of a purchase and exactly the eggs for the 5 free places
   * (Max shows 5): lucky draws fill them in 3 purchases (TC-19-05)
   */
  'double-chances-45': () => {
    const save = withChickens({ 1: 45 }, 0);
    const eggs = [0, 1, 2, 3, 4].reduce(
      (sum, k) => sum + unitPrice(BALANCE.chicken.priceBase, save.bought.chicken + k),
      0,
    );
    return state({ ...save, eggs, upgrades: { chickenDoubleBuy: 10 } });
  },
  /** A new round with 1,103 eggs and the last tier of both discounts: 20% off the base price (TC-19-07) */
  discounts: () =>
    state({ ...newSave(), eggs: 1_103, upgrades: { chickenDiscount: 10, clickerDiscount: 10 } }),
  /** Disposable cosmetic shop fixture; never saved or sent to an account. */
  cosmetics: () =>
    state({
      ...newSave(),
      xp: 1e24,
      goldenEggs: COSMETICS.meadow.price,
      upgrades: Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])),
    }),
};

/** The test state named in ?state=, or undefined for no or an unknown name. */
export function testState(name: string | null): PrototypeState | undefined {
  const make = name !== null && Object.hasOwn(TEST_STATES, name) ? TEST_STATES[name] : undefined;
  return make?.();
}
