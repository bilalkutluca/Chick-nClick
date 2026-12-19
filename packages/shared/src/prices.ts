// Prices of Level 1 chickens and auto-clickers (GDD §3.6).

import { BALANCE, type UnitKind } from './data/balance.js';

// Floating-point guard: 1.1 × 10² is 110.00000000000001 in JS and must cost 110, not 111.
// Relative, a few ulps wide. A bigger tolerance (1e-12) made prices 1 egg too cheap from n ≈ 100,000 on.
const CEIL_TOLERANCE = 4 * Number.EPSILON;

/** Price base of a kind before upgrades; permanent discounts only shrink the base (§3.6). */
export function priceBase(kind: UnitKind): number {
  return BALANCE[kind].priceBase;
}

/**
 * Price of the next unit: ⌈base × (1 + n)²⌉, where n is the number bought this round.
 * Pass a discounted base when the player owns a base-price upgrade. `exponent` is only changed by the balance
 * simulation, which scans the curve in small steps (§7.2).
 */
export function unitPrice(
  base: number,
  bought: number,
  exponent: number = BALANCE.priceExponent,
): number {
  if (!Number.isInteger(bought) || bought < 0) {
    throw new RangeError(`bought must be a non-negative integer, got ${bought}`);
  }
  // A price that does not grow would let maxPurchase buy forever
  if (!Number.isFinite(exponent) || exponent <= 0) {
    throw new RangeError(`exponent must be a finite number > 0, got ${exponent}`);
  }
  const raw = base * (1 + bought) ** exponent;
  return Math.ceil(raw * (1 - CEIL_TOLERANCE));
}

export interface MaxPurchase {
  /** How many units the Max button buys */
  count: number;
  /** Total eggs they cost */
  cost: number;
}

/**
 * What the Max button buys: as many units as `eggs` pay for, one price step at a time, up to `limit` units.
 * A loop is enough: even 10^18 eggs only pay for ~880k chickens, which takes a few milliseconds.
 * `limit` may be Infinity (Max with auto-merge); the loop still stops because prices keep growing.
 */
export function maxPurchase(
  base: number,
  bought: number,
  eggs: number,
  limit: number,
  exponent: number = BALANCE.priceExponent,
): MaxPurchase {
  // NaN or Infinity eggs, or a price that never grows, would buy up to the limit or loop forever
  if (!Number.isFinite(eggs) || eggs < 0) {
    throw new RangeError(`eggs must be a finite number >= 0, got ${eggs}`);
  }
  if (!Number.isFinite(base) || base <= 0) {
    throw new RangeError(`base must be a finite number > 0, got ${base}`);
  }
  let count = 0;
  let cost = 0;
  while (count < limit) {
    const price = unitPrice(base, bought + count, exponent);
    if (cost + price > eggs) break;
    cost += price;
    count += 1;
  }
  return { count, cost };
}
