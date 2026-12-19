// How amounts are shown on screen (GDD §1, §7.1; decided in #219): 1.2K, 3.4M … 999.9Dc, then 1.2e36.
// At most one decimal, always rounded down, no trailing ".0"; below 1,000 too (1.75 → "1.7").

import { NUMBER_SUFFIXES } from './data/number-suffixes.js';

/** Amounts are never negative and always finite (§7.1); anything else is a bug and must not reach the screen. */
function assertAmount(value: number): void {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`amount must be a finite number >= 0, got ${value}`);
  }
}

/**
 * The digits and the exponent of the shortest decimal form of `value`, the one JavaScript prints: 1.05e22 gives
 * "105" and 22. Cutting these digits, instead of dividing by a power of ten and rounding down, keeps exact decimals
 * exact: 1.05e22 / 1e20 is 104.99999999999999 in floating point, which would show "10.4Sx".
 */
function decimalDigits(value: number): { digits: string; exponent: number } {
  const [mantissa = '0', exponent = '0'] = value.toExponential().split('e');
  return { digits: mantissa.replace('.', ''), exponent: Number(exponent) };
}

/** The first `wholeDigits` digits, then one more as the decimal unless it is 0 (`digits` has no leading zero). */
function cut(digits: string, wholeDigits: number): string {
  const padded = digits.padEnd(wholeDigits + 1, '0');
  const whole = wholeDigits > 0 ? padded.slice(0, wholeDigits) : '0';
  const tenth = padded.charAt(wholeDigits);
  return tenth === '0' ? whole : `${whole}.${tenth}`;
}

/** An amount of eggs, XP, golden eggs, points or units: "999.9", "1.2K", "7.8Qa", "1.2e36". */
export function formatAmount(value: number): string {
  assertAmount(value);
  const { digits, exponent } = decimalDigits(value);
  // Below 0.1 there is no first decimal to show
  if (exponent < -1) return '0';
  // 0.1 to 999.9: 0.5 has no whole digit of its own, 999.7 has three
  if (exponent < 3) return cut(digits, exponent + 1);
  const group = Math.floor(exponent / 3);
  const suffix = NUMBER_SUFFIXES[group - 1];
  if (suffix === undefined) return `${cut(digits, 1)}e${exponent}`;
  return cut(digits, exponent - 3 * group + 1) + suffix;
}

/**
 * The prestige multiplier, which is not an amount: up to three decimals without trailing zeros (×1.075, ×1.75, ×2),
 * since 1 + 0.075 × points never has more. From 1,000 on it is shortened like an amount.
 */
export function formatMultiplier(value: number): string {
  assertAmount(value);
  // Rounded, not cut: 1 + 0.075 × 3 is 1.2249999999999999 in floating point and must show 1.225
  const rounded = Math.round(value * 1000) / 1000;
  return rounded < 1000 ? String(rounded) : formatAmount(rounded);
}
