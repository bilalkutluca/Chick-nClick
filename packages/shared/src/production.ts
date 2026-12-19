// Click value and the eggs a manual or automatic click yields (GDD §3.1, §3.7).

import { BALANCE } from './data/balance.js';
import { totalPower, unitPower, type LevelCounts } from './units.js';

/** Returns a number in [0, 1); passed in so every roll is reproducible in tests and on the server. */
export type Rng = () => number;

/** Critical hit and double click stats; manual clicks and auto-clickers each have their own (§3.1). */
export interface ClickStats {
  /** Chance in [0, 1] that the click is a critical hit */
  critChance: number;
  /** Eggs of a critical hit are multiplied by this */
  critMultiplier: number;
  /** Chance in [0, 1] that the click counts twice */
  doubleChance: number;
}

export interface ClickResult {
  eggs: number;
  critical: boolean;
  double: boolean;
}

/** Click value T = Σ p(Lᵢ) × prestige multiplier over every chicken in the coop. */
export function clickValue(chickens: LevelCounts, prestigeMultiplier: number): number {
  return totalPower('chicken', chickens) * prestigeMultiplier;
}

/** Rolls the critical hit and the double click separately (critical first) and applies them to `eggs`. */
export function rollClick(eggs: number, stats: ClickStats, rng: Rng): ClickResult {
  const critical = rng() < stats.critChance;
  const double = rng() < stats.doubleChance;
  let total = eggs;
  if (critical) total *= stats.critMultiplier;
  if (double) total *= 2;
  return { eggs: total, critical, double };
}

/** A manual click: T × combo × feed multiplier, then critical hit and double click. */
export function manualClick(
  clickValueT: number,
  combo: number,
  feedMultiplier: number,
  stats: ClickStats,
  rng: Rng,
): ClickResult {
  return rollClick(clickValueT * combo * feedMultiplier, stats, rng);
}

/** One click of a Level `level` auto-clicker: T × clicker power × feed multiplier; no combo. */
export function autoClick(
  clickValueT: number,
  level: number,
  feedMultiplier: number,
  stats: ClickStats,
  rng: Rng,
): ClickResult {
  return rollClick(clickValueT * unitPower('clicker', level) * feedMultiplier, stats, rng);
}

/**
 * Whether a manual click at `now` (ms) counts: at most 20 in any one-second window (§3.1).
 * `recent` holds the times of the clicks that counted; returns the window to keep for the next call.
 */
export function acceptManualClick(
  recent: readonly number[],
  now: number,
): { accepted: boolean; recent: readonly number[] } {
  if (!Number.isFinite(now) || now < 0 || (recent.at(-1) ?? 0) > now) {
    return { accepted: false, recent };
  }
  const window = recent.filter((t) => now - t < 1000);
  if (window.length >= BALANCE.maxManualClicksPerSecond) {
    return { accepted: false, recent: window };
  }
  return { accepted: true, recent: [...window, now] };
}
