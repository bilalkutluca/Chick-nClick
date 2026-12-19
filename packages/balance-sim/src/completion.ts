import { BASE_UPGRADE_IDS, UPGRADE_IDS, UPGRADES, type UpgradeTable } from '@chicken-farm/shared';
import type { RunResult } from './simulate-run.js';
export interface CompletionPoint {
  seconds: number;
  round: number;
}
/** Measures events, not round-end timestamps; null means not completed in the observed run. */
export function upgradeCompletion(run: RunResult, table: UpgradeTable = UPGRADES) {
  const tier = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0]));
  let elapsed = 0;
  let original: CompletionPoint | null = null;
  let expanded: CompletionPoint | null = null;
  for (const round of run.rounds) {
    for (const purchase of round.result.upgradesBought) {
      tier[purchase.id] = Math.max(tier[purchase.id]!, purchase.tier);
      const point = { seconds: elapsed + purchase.second, round: round.round };
      if (original === null && BASE_UPGRADE_IDS.every((id) => tier[id]! >= table[id].maxTier))
        original = point;
      if (expanded === null && UPGRADE_IDS.every((id) => tier[id]! >= table[id].maxTier))
        expanded = point;
    }
    if (round.result.seconds === null) break;
    elapsed += round.result.seconds;
  }
  return {
    original,
    expanded,
    originalTierCount: BASE_UPGRADE_IDS.reduce((sum, id) => sum + table[id].maxTier, 0),
    expandedTierCount: UPGRADE_IDS.reduce((sum, id) => sum + table[id].maxTier, 0),
  };
}
