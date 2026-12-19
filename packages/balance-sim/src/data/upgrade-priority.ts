// What the simulated player buys with golden eggs (GDD §7.2). This is the player's habit, not game data: the
// upgrade list itself lives in @chicken-farm/shared.

import type { UpgradeId } from '@chicken-farm/shared';

export interface PriorityStep {
  id: UpgradeId;
  /** Buy tiers of this upgrade until it has reached this one */
  tier: number;
}

/**
 * Bought in this order, saving for the current step; once the list is done, the cheapest next tier of any
 * upgrade (when `spendLeftovers` is on).
 */
export const UPGRADE_PRIORITY: readonly PriorityStep[] = [
  { id: 'comboCap', tier: 2 },
  { id: 'manualCritChance', tier: 2 },
  { id: 'chickenAutoMerge', tier: 1 },
  { id: 'clickerInterval', tier: 4 },
  { id: 'manualCritMultiplier', tier: 3 },
  { id: 'manualDoubleChance', tier: 3 },
  { id: 'chickenDiscount', tier: 3 },
  { id: 'chickenDoubleBuy', tier: 3 },
  { id: 'clickerAutoMerge', tier: 1 },
];
