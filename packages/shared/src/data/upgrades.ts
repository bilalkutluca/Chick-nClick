// The 17 original permanent upgrades plus three capped late-game branches (GDD §4.1). One rule for every numeric upgrade: value = start + perTier × tier
// (discounts: base × (1 − perTier × tier)). The start values are in BALANCE and BASE_STATS; the costs and steps
// here were set by the balance simulation (#142). Tier k costs baseCost × 2^(k−1).

import { OFFLINE_HOURS_PER_TIER, OFFLINE_MAX_TIER } from '../progression.js';

export type UpgradeId =
  | 'manualCritChance'
  | 'manualCritMultiplier'
  | 'manualDoubleChance'
  | 'comboCap'
  | 'clickerInterval'
  | 'clickerCritChance'
  | 'clickerCritMultiplier'
  | 'clickerDoubleChance'
  | 'chickenDoubleBuy'
  | 'clickerDoubleBuy'
  | 'chickenDiscount'
  | 'clickerDiscount'
  | 'chickenDoubleMerge'
  | 'clickerDoubleMerge'
  | 'chickenAutoMerge'
  | 'clickerAutoMerge'
  | 'offlineLimit'
  | 'lateManualCritMultiplier'
  | 'lateClickerCritMultiplier'
  | 'lateComboCap';

export type UpgradeArea = 'manual' | 'clicker' | 'buying' | 'merging' | 'offline' | 'late';

export interface UpgradeDef {
  area: UpgradeArea;
  /** Golden eggs for tier 1 */
  baseCost: number;
  maxTier: number;
  /** Added to the start value per tier; 1 for an on/off upgrade */
  perTier: number;
}

export type UpgradeTable = { readonly [K in UpgradeId]: UpgradeDef };

/** The order of the design doc (§4.1) */
export const BASE_UPGRADE_IDS = [
  'manualCritChance',
  'manualCritMultiplier',
  'manualDoubleChance',
  'comboCap',
  'clickerInterval',
  'clickerCritChance',
  'clickerCritMultiplier',
  'clickerDoubleChance',
  'chickenDoubleBuy',
  'clickerDoubleBuy',
  'chickenDiscount',
  'clickerDiscount',
  'chickenDoubleMerge',
  'clickerDoubleMerge',
  'chickenAutoMerge',
  'clickerAutoMerge',
  'offlineLimit',
] as const satisfies readonly UpgradeId[];

export const LATE_UPGRADE_IDS = [
  'lateManualCritMultiplier',
  'lateClickerCritMultiplier',
  'lateComboCap',
] as const satisfies readonly UpgradeId[];
export const UPGRADE_IDS: readonly UpgradeId[] = [...BASE_UPGRADE_IDS, ...LATE_UPGRADE_IDS];

export const UPGRADES: UpgradeTable = {
  lateManualCritMultiplier: { area: 'late', baseCost: 4_294_967_296, maxTier: 6, perTier: 0.5 },
  lateClickerCritMultiplier: { area: 'late', baseCost: 8_589_934_592, maxTier: 6, perTier: 0.5 },
  lateComboCap: { area: 'late', baseCost: 17_179_869_184, maxTier: 6, perTier: 0.1 },
  manualCritChance: { area: 'manual', baseCost: 2, maxTier: 10, perTier: 0.01 }, // set in #142
  manualCritMultiplier: { area: 'manual', baseCost: 4, maxTier: 10, perTier: 0.5 }, // set in #142
  manualDoubleChance: { area: 'manual', baseCost: 4, maxTier: 10, perTier: 0.01 }, // set in #142
  // +0.1x per tier (§3.2); baseCost and maxTier set in #142
  comboCap: { area: 'manual', baseCost: 2, maxTier: 10, perTier: 0.1 },
  clickerInterval: { area: 'clicker', baseCost: 4, maxTier: 10, perTier: -0.5 }, // 10 s down to 5 s (§3.7)
  clickerCritChance: { area: 'clicker', baseCost: 2, maxTier: 10, perTier: 0.01 }, // set in #142
  clickerCritMultiplier: { area: 'clicker', baseCost: 4, maxTier: 10, perTier: 0.5 }, // set in #142
  clickerDoubleChance: { area: 'clicker', baseCost: 4, maxTier: 10, perTier: 0.01 }, // set in #142
  chickenDoubleBuy: { area: 'buying', baseCost: 8, maxTier: 10, perTier: 0.02 }, // set in #142
  clickerDoubleBuy: { area: 'buying', baseCost: 8, maxTier: 10, perTier: 0.02 }, // set in #142
  chickenDiscount: { area: 'buying', baseCost: 8, maxTier: 10, perTier: 0.02 }, // set in #142
  clickerDiscount: { area: 'buying', baseCost: 8, maxTier: 10, perTier: 0.02 }, // set in #142
  chickenDoubleMerge: { area: 'merging', baseCost: 16, maxTier: 10, perTier: 0.01 }, // set in #142
  clickerDoubleMerge: { area: 'merging', baseCost: 16, maxTier: 10, perTier: 0.01 }, // set in #142
  chickenAutoMerge: { area: 'merging', baseCost: 2000, maxTier: 1, perTier: 1 }, // one tier (§4.1)
  clickerAutoMerge: { area: 'merging', baseCost: 4000, maxTier: 1, perTier: 1 }, // one tier (§4.1)
  offlineLimit: {
    area: 'offline',
    baseCost: 8, // set in #142
    maxTier: OFFLINE_MAX_TIER,
    perTier: OFFLINE_HOURS_PER_TIER,
  }, // 4 h up to 12 h (§5.2); the limit itself comes from offlineTimeLimitSeconds(offlineTier)
};
