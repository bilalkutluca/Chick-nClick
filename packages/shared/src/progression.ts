// Deterministic progression formulas from GDD §§3.1, 3.2, 3.7, 3.8, 4.1, 4.2, 5.1 and 5.2.
// Shared by client, server and balance simulation (§7).
// All durations are in seconds; probabilities and combo fill are in [0, 1].

import { BALANCE } from './data/balance.js';

// ---- Tunable constants (the balance simulation may change these, §7.2) ----

/** §5.1: cumulative XP threshold for reaching level L+1 is XP_BASE × XP_GROWTH^(L−1). */
export const XP_BASE = 1_000;
export const XP_GROWTH = 3;
/** §4.2: P_total = ⌊PRESTIGE_POINT_SCALE × √(XP / E_min)⌋. */
export const PRESTIGE_POINT_SCALE = 10;
/** §4.2: each prestige point adds this much to the click-value multiplier. */
export const PRESTIGE_BONUS_PER_POINT = 0.075;
/** §3.2: combo cap before any upgrade. */
export const BASE_COMBO_CAP = 2;
/** §3.8: fixed manual click rate used in R; the player's real rate is ignored. */
export const REFERENCE_MANUAL_CLICKS_PER_SECOND = 5;
/** §5.2: offline limit is 4 h, +1 h per purchased tier, 8 tiers. */
export const OFFLINE_BASE_HOURS = 4;
export const OFFLINE_HOURS_PER_TIER = 1;
export const OFFLINE_MAX_TIER = 8;
/** §3.8: feed prices expressed in seconds of reference income R. */
export const FEED_PRICE_SECONDS = { corn: 20, worm: 80, mystery: 210 } as const;

// ---- Validation helpers ----

function atLeast(name: string, value: number, minimum: number): void {
  if (!Number.isFinite(value) || value < minimum) {
    throw new RangeError(`${name} must be finite and >= ${minimum}`);
  }
}

function positive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be finite and > 0`);
  }
}

function integerAtLeast(name: string, value: number, minimum: number): void {
  atLeast(name, value, minimum);
  if (!Number.isSafeInteger(value)) throw new RangeError(`${name} must be a safe integer`);
}

function probability(name: string, value: number): void {
  atLeast(name, value, 0);
  if (value > 1) throw new RangeError(`${name} must be <= 1`);
}

// ---- Player level and golden eggs (§5.1) ----

/**
 * Cumulative lifetime XP at which a player at currentLevel reaches currentLevel + 1.
 * Level 2 at 1,000 XP, level 3 at 3,000, level 4 at 9,000. These are totals, not per-level increments.
 */
export function nextLevelXp(currentLevel: number): number {
  integerAtLeast('currentLevel', currentLevel, 1);
  return XP_BASE * XP_GROWTH ** (currentLevel - 1);
}

/**
 * XP is lifetime eggs earned (offline included) and is never reset by prestige (§4.3),
 * so the same value drives both player level and prestige points.
 * Starting level is 1. Thresholds are compared directly to avoid log rounding at boundaries.
 */
export function playerLevelFromXp(totalXp: number): number {
  atLeast('totalXp', totalXp, 0);
  let level = 1;
  while (totalXp >= nextLevelXp(level)) level += 1;
  return level;
}

export interface XpProgress {
  level: number;
  /** Lifetime XP at which `level` was reached (0 for level 1) */
  levelXp: number;
  /** Lifetime XP at which the next level is reached */
  nextLevelXp: number;
  /** Share of the way from `levelXp` to `nextLevelXp`, 0 ≤ fraction < 1: the fill of the XP bar */
  fraction: number;
}

/** Where `totalXp` stands between the current level and the next one (§5.1), for the level display and XP bar. */
export function xpProgress(totalXp: number): XpProgress {
  const level = playerLevelFromXp(totalXp);
  const levelXp = level === 1 ? 0 : nextLevelXp(level - 1);
  const next = nextLevelXp(level);
  return { level, levelXp, nextLevelXp: next, fraction: (totalXp - levelXp) / (next - levelXp) };
}

/** Golden eggs for reaching `level`. Level 1 is the starting level and is never rewarded. */
export function levelReward(level: number): number {
  integerAtLeast('level', level, 1);
  return 2 ** (level - 1);
}

/** Sum of levelReward for every level crossed in (previous, current], incl. multi-level offline gains. */
export function levelRewardsBetweenXp(previousXp: number, totalXp: number): number {
  atLeast('previousXp', previousXp, 0);
  atLeast('totalXp', totalXp, 0);
  if (totalXp < previousXp) throw new RangeError('totalXp must be >= previousXp');
  const previousLevel = playerLevelFromXp(previousXp);
  const currentLevel = playerLevelFromXp(totalXp);
  // Σ_{k=p+1}^{c} 2^(k−1) = 2^c − 2^p
  return 2 ** currentLevel - 2 ** previousLevel;
}

/**
 * Lowest player level whose level rewards add up to at least `goldenEggs` (level 1 for 0).
 * Used to ask "what level buys everything": the level-reward sum for level L is 2^L − 2 (§5.1).
 */
export function levelForGoldenEggs(goldenEggs: number): number {
  atLeast('goldenEggs', goldenEggs, 0);
  let level = 1;
  while (levelRewardsBetweenXp(0, level === 1 ? 0 : nextLevelXp(level - 1)) < goldenEggs)
    level += 1;
  return level;
}

// ---- Prestige (§4.2) ----

/**
 * Lifetime point entitlement ⌊10 × √(XP / E_min)⌋; eMin comes from the balance simulation.
 * Computed as the largest P with P² × E_min ≤ 100 × XP, so a sqrt result like 14.999999…
 * can never cost the player a point at an exact boundary.
 */

export function totalPrestigePoints(totalXp: number, eMin: number): number {
  atLeast('totalXp', totalXp, 0);
  positive('eMin', eMin);

  const scaledXp = PRESTIGE_POINT_SCALE ** 2 * totalXp;

  if (!Number.isFinite(scaledXp)) {
    throw new RangeError('totalXp is too large to calculate prestige points safely');
  }

  const ratio = scaledXp / eMin;

  if (!Number.isFinite(ratio)) {
    throw new RangeError('Prestige point calculation exceeds the safe numeric range');
  }

  const estimate = Math.sqrt(ratio);

  if (!Number.isFinite(estimate) || estimate > Number.MAX_SAFE_INTEGER) {
    throw new RangeError('Prestige points exceed the safe integer range');
  }

  const fits = (points: number): boolean => (points / PRESTIGE_POINT_SCALE) ** 2 * eMin <= totalXp;

  let points = Math.floor(estimate);

  while (fits(points + 1)) points++;
  while (points > 0 && !fits(points)) points--;

  return points;
}

/**
 * New points granted by prestiging now; pointsTaken is the lifetime total already received.
 * Eligibility (a level 6 chicken reached at least once this round, even if it later died)
 * is checked by the caller. A result of 0 means the prestige button is disabled.
 */
export function prestigePointsAvailable(
  totalXp: number,
  eMin: number,
  pointsTaken: number,
): number {
  integerAtLeast('pointsTaken', pointsTaken, 0);
  return Math.max(0, totalPrestigePoints(totalXp, eMin) - pointsTaken);
}

/** Multiplier already folded into T (§3.1); never apply it again on top of T. */
export function prestigeMultiplier(
  totalPoints: number,
  bonusPerPoint: number = PRESTIGE_BONUS_PER_POINT,
): number {
  integerAtLeast('totalPoints', totalPoints, 0);
  atLeast('bonusPerPoint', bonusPerPoint, 0);
  return 1 + bonusPerPoint * totalPoints;
}

// ---- Permanent upgrades (§4.1) ----

/** requestedTier is 1-based. null means the upgrade cannot be bought beyond its tier cap. */
export function upgradeTierCost(
  baseCost: number,
  requestedTier: number,
  maxTier: number,
): number | null {
  atLeast('baseCost', baseCost, 0);
  integerAtLeast('requestedTier', requestedTier, 1);
  integerAtLeast('maxTier', maxTier, 1);
  return requestedTier > maxTier ? null : baseCost * 2 ** (requestedTier - 1);
}

// ---- Clicks (§3.1, §3.7) ----

/** Automatic clicks per second: Σ clicker power / common interval (§3.7, §3.8). */
export function autoClickRate(totalClickerPower: number, intervalSeconds: number): number {
  atLeast('totalClickerPower', totalClickerPower, 0);
  positive('intervalSeconds', intervalSeconds);
  return totalClickerPower / intervalSeconds;
}

/**
 * Expected value of a click: critical and double-click rolls are independent and can stack.
 * Example from §5.2: 10% crit at 5x and no double click → 1.4.
 */
export function expectedClickMultiplier(
  criticalChance: number,
  criticalMultiplier: number,
  doubleClickChance: number,
): number {
  probability('criticalChance', criticalChance);
  atLeast('criticalMultiplier', criticalMultiplier, 1);
  probability('doubleClickChance', doubleClickChance);
  return (1 + criticalChance * (criticalMultiplier - 1)) * (1 + doubleClickChance);
}

// ---- Offline progress (§5.2) ----

/** Purchased tiers 0–8: 4 h base, +1 h per tier, 12 h at the cap. Out-of-range tiers are invalid data. */
export function offlineTimeLimitSeconds(upgradeTier: number): number {
  integerAtLeast('upgradeTier', upgradeTier, 0);
  if (upgradeTier > OFFLINE_MAX_TIER) {
    throw new RangeError(`upgradeTier must be <= ${OFFLINE_MAX_TIER}`);
  }
  return (OFFLINE_BASE_HOURS + OFFLINE_HOURS_PER_TIER * upgradeTier) * 60 * 60;
}

export interface OfflineEarningsInput {
  /**
   * T = Σ p(Lᵢ) × prestige multiplier (§3.1). Prestige is already included;
   * combo and feed are never part of T and do not apply offline.
   */
  clickValue: number;
  totalClickerPower: number;
  intervalSeconds: number;
  /** The auto-clicker's own crit and double-click stats, not the manual ones. */
  criticalChance: number;
  criticalMultiplier: number;
  doubleClickChance: number;
  /** Elapsed time determined from server timestamps by the caller. */
  elapsedSeconds: number;
  /** Purchased tiers of the offline time-limit upgrade, 0–8. */
  offlineUpgradeTier: number;
}

/** 100% of expected auto-clicker income; fractional eggs are not rounded. */
export function offlineEarnings(input: OfflineEarningsInput): number {
  atLeast('clickValue', input.clickValue, 0);
  atLeast('elapsedSeconds', input.elapsedSeconds, 0);
  const rate = autoClickRate(input.totalClickerPower, input.intervalSeconds);
  const expected = expectedClickMultiplier(
    input.criticalChance,
    input.criticalMultiplier,
    input.doubleClickChance,
  );
  const seconds = Math.min(input.elapsedSeconds, offlineTimeLimitSeconds(input.offlineUpgradeTier));
  return input.clickValue * rate * expected * seconds;
}

// ---- Combo (§3.2) ----

/** The bar after one manual click, at most full. */
export function comboFillAfterClick(
  fill: number,
  fillPerClick: number = BALANCE.combo.fillPerClick,
): number {
  probability('fill', fill);
  atLeast('fillPerClick', fillPerClick, 0);
  return Math.min(1, fill + fillPerClick);
}

/** The bar after `seconds` without a click, at least empty. */
export function comboFillAfterDecay(
  fill: number,
  seconds: number,
  decayPerSecond: number = BALANCE.combo.decayPerSecond,
): number {
  probability('fill', fill);
  atLeast('seconds', seconds, 0);
  atLeast('decayPerSecond', decayPerSecond, 0);
  return Math.max(0, fill - decayPerSecond * seconds);
}

/** Applies to manual clicks only. The caller supplies the upgraded cap. */
export function comboMultiplier(fill: number, cap = BASE_COMBO_CAP): number {
  probability('fill', fill);
  atLeast('cap', cap, 1);
  return 1 + fill * (cap - 1);
}

// ---- Feeds (§3.8) ----

/** R = T × (automatic click rate + 5). Crit, double click and combo are intentionally excluded. */
export function feedReferenceIncome(clickValue: number, automaticClickRate: number): number {
  atLeast('clickValue', clickValue, 0);
  atLeast('automaticClickRate', automaticClickRate, 0);
  return clickValue * (automaticClickRate + REFERENCE_MANUAL_CLICKS_PER_SECOND);
}

export function feedPrices(referenceIncome: number): {
  corn: number;
  worm: number;
  mystery: number;
} {
  atLeast('referenceIncome', referenceIncome, 0);
  return {
    corn: FEED_PRICE_SECONDS.corn * referenceIncome,
    worm: FEED_PRICE_SECONDS.worm * referenceIncome,
    mystery: FEED_PRICE_SECONDS.mystery * referenceIncome,
  };
}
