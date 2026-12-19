// The simulated player and the economy of one run (GDD §7.2). Every number a run may change lives here; the
// formulas themselves come from @chicken-farm/shared and are never written a second time.

import {
  BALANCE,
  BASE_STATS,
  PRESTIGE_BONUS_PER_POINT,
  REFERENCE_MANUAL_CLICKS_PER_SECOND,
  UPGRADES,
  type BaseStats,
  type Rng,
  type UpgradeTable,
} from '@chicken-farm/shared';
import { UPGRADE_PRIORITY, type PriorityStep } from './data/upgrade-priority.js';

export interface SimConfig extends BaseStats {
  /** Manual clicks per second of active play (§7.2); at most BALANCE.maxManualClicksPerSecond count */
  manualClicksPerSecond: number;
  /** Merge presses per second until auto-merge; each press merges one triple (§3.5, §7.2) */
  mergePressesPerSecond: number;
  /** Combo bar (§3.2): fill added by each manual click and fill lost per second */
  comboFillPerClick: number;
  comboDecayPerSecond: number;
  /** Click-value bonus per prestige point (§4.2: 10 %); a sweep can change it */
  prestigeBonusPerPoint: number;
  /** Price = ⌈base × (1 + n)^exponent⌉ (§3.6) */
  priceExponent: number;
  /** The upgrade list and costs; tests and sweeps can swap it (§4.1) */
  upgrades: UpgradeTable;
  /** Golden eggs go to these upgrades first, in order, saving for the current one */
  upgradePriority: readonly PriorityStep[];
  /** After the list, buy the cheapest next tier of any upgrade while golden eggs allow */
  spendLeftovers: boolean;
}

/** The targets of GDD §7.2 the report checks a run against; seconds, and the round-to-round ratio of Level 6 times. */
export const TARGETS = {
  level3MaxSeconds: 600,
  firstPrestigeMinSeconds: 3600,
  firstPrestigeMaxSeconds: 5400,
  /** Level 6 time of round k ÷ round k−1: each prestige makes the next round 2–3 times faster */
  roundRatioMin: 1 / 3,
  roundRatioMax: 1 / 2,
  // The three below are assumptions for the PO to confirm; the design doc only says "a few" or "around".
  /** Level 8 of a round played on after the first prestige: §3.6/§7.2 give no time, so the same 6 h as "—" */
  laterRoundMaxSeconds: 6 * 3600,
  /** §7.2 "Level 10 after a few prestiges": read as at most 5 */
  level10MaxPrestiges: 5,
  /** §3.5 "chicken auto-merge around the first prestige": bought by round 2, before that round's Level 6 */
  autoMergeByRound: 2,
  /** Round 1 is played by hand: buying chicken auto-merge before this share of round 1's Level 6 time is too early */
  autoMergeMinShareOfRound1: 0.5,
} as const;

/** A Level 1 auto-clicker costs this many times a chicken (§3.6); sweeps keep the ratio. */
export const CLICKER_PRICE_FACTOR = BALANCE.clicker.priceBase / BALANCE.chicken.priceBase;

/**
 * Starting point for the team's discussion (#139): the design doc's values where it has them, proposals where
 * §7.2 says "Belirlenecek" (combo speeds, critical and double click chances, critical multiplier).
 */
export const DEFAULT_CONFIG: SimConfig = {
  ...BASE_STATS,
  manualClicksPerSecond: REFERENCE_MANUAL_CLICKS_PER_SECOND,
  mergePressesPerSecond: 1,
  prestigeBonusPerPoint: PRESTIGE_BONUS_PER_POINT,
  // Full after 4 s of clicking at 5 per second, empty after 5 s without a click
  comboFillPerClick: BALANCE.combo.fillPerClick,
  comboDecayPerSecond: BALANCE.combo.decayPerSecond,
  priceExponent: BALANCE.priceExponent,
  upgrades: UPGRADES,
  upgradePriority: UPGRADE_PRIORITY,
  spendLeftovers: true,
};

/** A player who never spends golden eggs: the round as it was before upgrades, for regression tests and sweeps. */
export const NO_SPENDING: Pick<SimConfig, 'upgradePriority' | 'spendLeftovers'> = {
  upgradePriority: [],
  spendLeftovers: false,
};

/** Mulberry32, a small seeded generator: the same seed replays a run exactly. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
