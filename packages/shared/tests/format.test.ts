import { describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatMultiplier,
  NUMBER_SUFFIXES,
  prestigeMultiplier,
} from '../src/index.js';

// The test case ids refer to docs/tests/cases/PBI-10-big-number-display.md; the rules are GDD §1 and #219.

const SUFFIXES = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
/** [suffix, power of ten it starts at] for K (10^3) to Dc (10^33) */
const STARTS = SUFFIXES.map((suffix, i) => [suffix, 3 * (i + 1)] as const);

describe('formatAmount', () => {
  it('uses the suffixes of GDD §1 in order', () => {
    expect(NUMBER_SUFFIXES).toEqual(SUFFIXES);
  });

  it.each(STARTS)('TC-10-01 %s starts at 10^%i', (suffix, power) => {
    expect(formatAmount(10 ** power)).toBe(`1${suffix}`);
  });

  it('TC-10-02 999.99 stays below 1K', () => {
    expect(formatAmount(999.99)).toBe('999.9');
  });

  it.each(STARTS)('TC-10-02 just below the next suffix stays at 999.9%s', (suffix, power) => {
    expect(formatAmount(999.99 * 10 ** power)).toBe(`999.9${suffix}`);
  });

  it('TC-10-02 the largest number below 1M is 999.9K, not 1000K', () => {
    const belowMillion = 999_999.9999999999;
    expect(belowMillion).toBeLessThan(1e6);
    expect(formatAmount(999_999)).toBe('999.9K');
    expect(formatAmount(belowMillion)).toBe('999.9K');
  });

  it.each([
    [1_250, '1.2K'],
    [1_299, '1.2K'],
    [1_050, '1K'],
    [2_500, '2.5K'],
    [12_345, '12.3K'],
    [123_456, '123.4K'],
    [2_300_000, '2.3M'],
  ])('TC-10-03 %d is %s: one decimal, rounded down, no trailing .0', (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });

  it.each([
    [0, '0'],
    [-0, '0'],
    [0.05, '0'],
    [0.5, '0.5'],
    [1.75, '1.7'],
    [5, '5'],
    [5.25, '5.2'],
    [999.7, '999.7'],
    [999.99, '999.9'],
  ])('TC-10-04 %d below 1,000 is %s', (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });

  it('TC-10-05 7.8 × 10^15 is 7.8Qa, never 7800T', () => {
    expect(formatAmount(7.8e12)).toBe('7.8T');
    expect(formatAmount(7.8e15)).toBe('7.8Qa');
  });

  it('TC-10-05 every power of ten from 10^3 to 10^35 has 1, 10 or 100 in front of its suffix', () => {
    for (let power = 3; power <= 35; power++) {
      const suffix = SUFFIXES[Math.floor(power / 3) - 1];
      const front = ['1', '10', '100'][power % 3];
      expect(formatAmount(10 ** power), `10^${power}`).toBe(`${front}${suffix}`);
    }
  });

  it.each([
    [1_200, '1.2K'],
    [3_400_000, '3.4M'],
    [5.6e9, '5.6B'],
    [7.8e12, '7.8T'],
    [4.1e9, '4.1B'],
    [3.3e18, '3.3Qi'],
    [1.05e22, '10.5Sx'],
  ])('TC-10-06 %d is %s', (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });

  it('TC-10-06 d × 10^(3k − 1) is d / 10 before the suffix for every d from 10 to 9,999', () => {
    STARTS.forEach(([suffix, power]) => {
      for (let d = 10; d < 10_000; d++) {
        const value = Number(`${d}e${power - 1}`);
        const front = d % 10 === 0 ? String(d / 10) : `${Math.floor(d / 10)}.${d % 10}`;
        expect(formatAmount(value), value.toExponential()).toBe(`${front}${suffix}`);
      }
    });
  });

  it.each([
    [1e36, '1e36'],
    [1.23e36, '1.2e36'],
    [9.99e40, '9.9e40'],
    [Number.MAX_VALUE, '1.7e308'],
  ])('TC-10-07 %d after Dc is %s', (value, text) => {
    expect(formatAmount(value)).toBe(text);
  });

  it.each([NaN, Infinity, -Infinity, -1, -0.5])('TC-10-08 refuses %d', (value) => {
    expect(() => formatAmount(value)).toThrow(RangeError);
  });
});

describe('formatMultiplier', () => {
  it.each([
    [0, '1'],
    [1, '1.075'],
    [3, '1.225'],
    [10, '1.75'],
  ])('TC-10-09 %i prestige points show ×%s', (points, text) => {
    expect(formatMultiplier(prestigeMultiplier(points))).toBe(text);
  });

  it('TC-10-09 keeps up to three decimals and drops trailing zeros', () => {
    expect(formatMultiplier(2)).toBe('2');
    expect(formatMultiplier(2.5)).toBe('2.5');
    expect(formatMultiplier(999.9994)).toBe('999.999');
  });

  it('TC-10-09 is shortened like an amount from 1,000 on', () => {
    // 1.43 × 10^15 points (TC-10-12) give a multiplier of about 1.07 × 10^14
    expect(formatMultiplier(prestigeMultiplier(1_431_782_106_327_635))).toBe('107.3T');
    expect(formatMultiplier(999.9996)).toBe('1K');
  });

  it.each([NaN, Infinity, -1])('refuses %d', (value) => {
    expect(() => formatMultiplier(value)).toThrow(RangeError);
  });
});
