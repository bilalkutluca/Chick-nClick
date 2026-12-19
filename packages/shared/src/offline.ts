// Offline earnings applied to a save (GDD §5.2). The server calls this when the game is opened, with the time
// between the server timestamp of the last save and its own clock, so the device clock has no say.

import type { OfflineSummary } from './api.js';
import { gainXp } from './player.js';
import { clickValue } from './production.js';
import { offlineEarnings, offlineTimeLimitSeconds, prestigeMultiplier } from './progression.js';
import type { SaveGame } from './save.js';
import { slotCount, totalPower, totalUnits } from './units.js';
import {
  UPGRADES,
  UPGRADE_IDS,
  LATE_UPGRADE_IDS,
  remainingBaseUpgradeTiers,
  upgradeEffects,
  type UpgradeEffects,
  type UpgradeTiers,
} from './upgrades.js';

/**
 * The bought tiers of a save. A missing upgrade is tier 0, a tier above the cap counts as the cap and ids this
 * version does not know are ignored, so a bad save gives no more than the rules allow and never throws.
 */
export function upgradeTiersOf(upgrades: SaveGame['upgrades']): UpgradeTiers {
  const tiers = Object.fromEntries(
    UPGRADE_IDS.map((id) => [id, Math.min(Math.max(0, upgrades[id] ?? 0), UPGRADES[id].maxTier)]),
  ) as unknown as UpgradeTiers;
  // A persisted tampered save stays readable, but locked late tiers cannot supply benefits.
  if (remainingBaseUpgradeTiers(tiers) !== 0) {
    return { ...tiers, ...Object.fromEntries(LATE_UPGRADE_IDS.map((id) => [id, 0])) };
  }
  return tiers;
}

export interface OfflineResult {
  save: SaveGame;
  /** null when nothing was earned: no auto-clicker, no time passed, or a save the rules cannot pay (see below) */
  summary: OfflineSummary | null;
}

/** T × (Σ clicker power / interval) × the auto-clickers' expected click × seconds (§5.2); seconds within the limit */
function autoEarnings(save: SaveGame, effects: UpgradeEffects, seconds: number): number {
  return offlineEarnings({
    clickValue: clickValue(save.units.chicken, prestigeMultiplier(save.prestigePointsTaken)),
    totalClickerPower: totalPower('clicker', save.units.clicker),
    intervalSeconds: effects.clickerIntervalSeconds,
    criticalChance: effects.auto.critChance,
    criticalMultiplier: effects.auto.critMultiplier,
    doubleClickChance: effects.auto.doubleChance,
    elapsedSeconds: seconds,
    offlineUpgradeTier: effects.offlineTier,
  });
}

/**
 * The expected eggs a second of the auto-clickers, as the top bar shows it (§1): the offline rule for one second.
 * Manual clicks, combo and feeds are not part of it.
 */
export function autoIncomePerSecond(save: SaveGame): number {
  return autoEarnings(save, upgradeEffects(upgradeTiersOf(save.upgrades)), 1);
}

/**
 * Adds the eggs the auto-clickers laid in `elapsedMs` (§5.2): T × (Σ clicker power / interval) × the expected
 * value of the auto-clickers' critical hit and double click × time, at most the offline limit of the save's
 * upgrade. Combo and feeds never apply. The eggs count as XP, and level rewards pay golden eggs. Pure.
 * A coop over its fixed capacity (§3.5) cannot come from the game, so it earns nothing until the cheat checks of
 * PBI-30 handle it; neither does a result that is not a finite number.
 */
export function applyOfflineEarnings(save: SaveGame, elapsedMs: number): OfflineResult {
  const nothing = { save, summary: null };
  if (
    totalUnits(save.units.chicken) > slotCount('chicken') ||
    totalUnits(save.units.clicker) > slotCount('clicker')
  ) {
    return nothing;
  }
  const tiers = upgradeTiersOf(save.upgrades);
  const effects = upgradeEffects(tiers);
  const seconds = Math.min(
    Math.max(0, elapsedMs) / 1000,
    offlineTimeLimitSeconds(effects.offlineTier),
  );
  const eggs = autoEarnings(save, effects, seconds);
  if (eggs === 0 || !Number.isFinite(eggs + save.xp + save.eggs)) return nothing;
  const player = gainXp(
    {
      xp: save.xp,
      goldenEggs: save.goldenEggs,
      prestigePoints: save.prestigePointsTaken,
      prestigeCount: save.prestigeCount,
      upgrades: tiers,
    },
    eggs,
  );
  const goldenEggs = player.goldenEggs - save.goldenEggs;
  return {
    save: { ...save, eggs: save.eggs + eggs, xp: player.xp, goldenEggs: player.goldenEggs },
    summary: { seconds: Math.floor(seconds), eggs, goldenEggs },
  };
}
