// What the permanent upgrades do and what they cost (GDD §4.1). Tiers are the saved state; every effect is
// computed from them, so the client, the server and the simulation always agree.

import { BALANCE, type UnitKind } from './data/balance.js';
import {
  BASE_UPGRADE_IDS,
  LATE_UPGRADE_IDS,
  UPGRADES,
  UPGRADE_IDS,
  type UpgradeId,
  type UpgradeTable,
} from './data/upgrades.js';
import type { PlayerProgress } from './player.js';
import type { ClickStats } from './production.js';
import { BASE_COMBO_CAP, upgradeTierCost } from './progression.js';

export * from './data/upgrades.js';

/** What a player has before any upgrade; the simulation's `SimConfig` extends it. */
export interface BaseStats {
  manual: ClickStats;
  auto: ClickStats;
  comboCap: number;
  clickerIntervalSeconds: number;
  chickenPriceBase: number;
  clickerPriceBase: number;
}

// Frozen so callers that spread it (the simulation's DEFAULT_CONFIG) cannot change the shared stats
export const BASE_STATS: BaseStats = Object.freeze({
  manual: Object.freeze({ ...BALANCE.manualClick }),
  auto: Object.freeze({ ...BALANCE.clicker.clickStats }),
  comboCap: BASE_COMBO_CAP,
  clickerIntervalSeconds: BALANCE.clicker.intervalSeconds,
  chickenPriceBase: BALANCE.chicken.priceBase,
  clickerPriceBase: BALANCE.clicker.priceBase,
});

/** Bought tiers per upgrade, 0 = not bought. */
export type UpgradeTiers = { readonly [K in UpgradeId]: number };

export function noUpgrades(): UpgradeTiers {
  return Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as unknown as UpgradeTiers;
}

export interface UpgradeEffects {
  manual: ClickStats;
  auto: ClickStats;
  comboCap: number;
  clickerIntervalSeconds: number;
  /** Base of the price formula after discounts (§3.6) */
  priceBase: Record<UnitKind, number>;
  doubleBuyChance: Record<UnitKind, number>;
  doubleMergeChance: Record<UnitKind, number>;
  autoMerge: Record<UnitKind, boolean>;
  /** Tier of the offline limit, for offlineTimeLimitSeconds */
  offlineTier: number;
}

function tierOf(tiers: UpgradeTiers, id: UpgradeId, table: UpgradeTable): number {
  const tier = tiers[id];
  if (!Number.isInteger(tier) || tier < 0 || tier > table[id].maxTier) {
    throw new RangeError(`${id} tier must be a whole number from 0 to ${table[id].maxTier}`);
  }
  return tier;
}

/** The three ways an upgrade moves a number, each checked to give a usable value. */
function readers(tiers: UpgradeTiers, table: UpgradeTable) {
  // start + perTier × tier
  const add = (id: UpgradeId, start: number): number =>
    start + table[id].perTier * tierOf(tiers, id, table);
  const chance = (id: UpgradeId, start: number): number => {
    const value = add(id, start);
    if (value < 0 || value > 1) throw new RangeError(`${id} would give a chance of ${value}`);
    return value;
  };
  const price = (id: UpgradeId, priceBase: number): number => {
    const discount = add(id, 0);
    if (discount < 0 || discount >= 1) {
      throw new RangeError(`${id} would give a discount of ${discount}`);
    }
    return priceBase * (1 - discount);
  };
  return { add, chance, price };
}

/** Remaining original tiers, independent of late purchases. Validates all original tiers. */
export function remainingBaseUpgradeTiers(
  tiers: UpgradeTiers,
  table: UpgradeTable = UPGRADES,
): number {
  return BASE_UPGRADE_IDS.reduce(
    (remaining, id) => remaining + table[id].maxTier - tierOf(tiers, id, table),
    0,
  );
}

export function isUpgradeUnlocked(
  tiers: UpgradeTiers,
  id: UpgradeId,
  table: UpgradeTable = UPGRADES,
): boolean {
  if (!Object.hasOwn(table, id)) throw new RangeError('Unknown upgrade');
  return table[id].area !== 'late' || remainingBaseUpgradeTiers(tiers, table) === 0;
}

/** Illegal late ownership cannot supply benefits or evade the spending check. */
function validateLateOwnership(tiers: UpgradeTiers, table: UpgradeTable) {
  for (const id of LATE_UPGRADE_IDS) {
    if (tierOf(tiers, id, table) > 0 && !isUpgradeUnlocked(tiers, id, table))
      throw new RangeError('Late upgrades require all original tiers');
  }
}

/** Applies every bought tier to the base. Throws RangeError for a bad tier or a chance ending above 1. */
export function upgradeEffects(
  tiers: UpgradeTiers,
  base: BaseStats = BASE_STATS,
  table: UpgradeTable = UPGRADES,
): UpgradeEffects {
  validateLateOwnership(tiers, table);
  const { add, chance, price } = readers(tiers, table);
  const interval = add('clickerInterval', base.clickerIntervalSeconds);
  if (interval <= 0) throw new RangeError('clickerInterval would give an interval of 0 or less');
  return {
    manual: {
      critChance: chance('manualCritChance', base.manual.critChance),
      critMultiplier: add(
        'lateManualCritMultiplier',
        add('manualCritMultiplier', base.manual.critMultiplier),
      ),
      doubleChance: chance('manualDoubleChance', base.manual.doubleChance),
    },
    auto: {
      critChance: chance('clickerCritChance', base.auto.critChance),
      critMultiplier: add(
        'lateClickerCritMultiplier',
        add('clickerCritMultiplier', base.auto.critMultiplier),
      ),
      doubleChance: chance('clickerDoubleChance', base.auto.doubleChance),
    },
    comboCap: add('lateComboCap', add('comboCap', base.comboCap)),
    clickerIntervalSeconds: interval,
    priceBase: {
      chicken: price('chickenDiscount', base.chickenPriceBase),
      clicker: price('clickerDiscount', base.clickerPriceBase),
    },
    doubleBuyChance: {
      chicken: chance('chickenDoubleBuy', 0),
      clicker: chance('clickerDoubleBuy', 0),
    },
    doubleMergeChance: {
      chicken: chance('chickenDoubleMerge', 0),
      clicker: chance('clickerDoubleMerge', 0),
    },
    autoMerge: {
      chicken: add('chickenAutoMerge', 0) >= 1,
      clicker: add('clickerAutoMerge', 0) >= 1,
    },
    offlineTier: tierOf(tiers, 'offlineLimit', table),
  };
}

/** Price of the next tier in golden eggs, null at the cap. Throws RangeError for a bad tier. */
export function nextUpgradeCost(
  tiers: UpgradeTiers,
  id: UpgradeId,
  table: UpgradeTable = UPGRADES,
): number | null {
  const unlocked = isUpgradeUnlocked(tiers, id, table);
  const tier = tierOf(tiers, id, table);
  if (!unlocked) return null;
  return upgradeTierCost(table[id].baseCost, tier + 1, table[id].maxTier);
}

/** Buys the next tier; the same object when at the cap or golden eggs are short (or not a number). */
export function buyUpgrade(
  player: PlayerProgress,
  id: UpgradeId,
  table: UpgradeTable = UPGRADES,
): PlayerProgress {
  const cost = nextUpgradeCost(player.upgrades, id, table);
  // Written as !(cost <= eggs) so a NaN balance from a corrupt save never buys anything
  if (cost === null || !(cost <= player.goldenEggs)) return player;
  return {
    ...player,
    goldenEggs: player.goldenEggs - cost,
    upgrades: { ...player.upgrades, [id]: player.upgrades[id] + 1 },
  };
}

/**
 * Golden eggs spent on these tiers: Σ upgradeTierCost over every tier bought (server golden-egg check).
 * Throws RangeError for a tier that is not a whole number from 0 to the cap, so the loop stays short.
 */
export function upgradesCost(tiers: UpgradeTiers, table: UpgradeTable = UPGRADES): number {
  validateLateOwnership(tiers, table);
  return UPGRADE_IDS.reduce((sum, id) => {
    const bought = tierOf(tiers, id, table);
    let spent = 0;
    for (let tier = 1; tier <= bought; tier++) {
      spent += upgradeTierCost(table[id].baseCost, tier, table[id].maxTier) ?? 0;
    }
    return sum + spent;
  }, 0);
}

/** Known saved IDs must be within caps and obey prerequisites. Unknown IDs remain forward-compatible. */
export function isSavedUpgradeStateValid(saved: Readonly<Record<string, number>>): boolean {
  const tiers = {
    ...noUpgrades(),
    ...Object.fromEntries(UPGRADE_IDS.map((id) => [id, saved[id] ?? 0])),
  };
  try {
    for (const id of UPGRADE_IDS) tierOf(tiers, id, UPGRADES);
    validateLateOwnership(tiers, UPGRADES);
    return true;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return false;
  }
}
