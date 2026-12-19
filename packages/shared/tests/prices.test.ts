import { describe, expect, it, vi } from 'vitest';
import { BALANCE, maxPurchase, priceBase, unitPrice } from '../src/index.js';

// The TC-01 reference prices (test plan of PBI-01) use the first price curve: chicken base 4.35, clicker base
// 43.5, exponent 2. The game's values live in data/balance.ts and were changed by the balance simulation (#142);
// the formulas are the same, so these tests keep checking them against the reference numbers.
vi.mock('../src/data/balance.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/data/balance.js')>();
  return {
    ...actual,
    BALANCE: {
      ...actual.BALANCE,
      priceExponent: 2,
      chicken: { ...actual.BALANCE.chicken, priceBase: 4.35 },
      clicker: { ...actual.BALANCE.clicker, priceBase: 43.5 },
    },
  };
});

describe('prices', () => {
  it.each([
    [0, 5],
    [1, 18],
    [2, 40],
    [3, 70],
    [4, 109],
    [9, 435],
    [19, 1_740],
    [49, 10_875],
  ])('TC-01-07 chicken number %i costs %i', (n, price) => {
    expect(unitPrice(priceBase('chicken'), n)).toBe(price);
  });

  it.each([
    [0, 44],
    [1, 174],
    [2, 392],
    [3, 696],
    [4, 1_088],
    [9, 4_350],
  ])('TC-01-08 clicker number %i costs %i', (n, price) => {
    expect(unitPrice(priceBase('clicker'), n)).toBe(price);
  });

  it('TC-01-08 the clicker base is 10 × the chicken base', () => {
    expect(BALANCE.clicker.priceBase).toBe(BALANCE.chicken.priceBase * 10);
  });

  it.each([-1, 0.5])('TC-01-07 purchase count %s is not valid', (n) => {
    expect(() => unitPrice(4.35, n)).toThrow(RangeError);
  });

  it('TC-01-09 prices are rounded up to whole numbers', () => {
    for (let n = 0; n <= 2_000; n++) {
      const diff = unitPrice(4.35, n) - 4.35 * (1 + n) ** 2;
      expect(diff >= -1e-6 && diff < 1).toBe(true);
    }
  });

  it('TC-01-09 a product that is already whole is not rounded up', () => {
    expect(unitPrice(4.35, 9)).toBe(435);
    expect(unitPrice(4.35, 19)).toBe(1_740);
    // 1.1 * 100 is slightly above 110 in floating point
    expect(unitPrice(1.1, 9)).toBe(110);
  });

  it('TC-01-09 a discounted base only changes the base', () => {
    expect([0, 1, 2].map((n) => unitPrice(4, n))).toEqual([4, 16, 36]);
    expect([0, 1, 2].map((n) => unitPrice(3.9, n))).toEqual([4, 16, 36]);
  });

  it('TC-01-09 prices stay exact late in a round', () => {
    // 4.35 × 185,683² = 149,980,067,727.15 and 43.5 × 107,209² = 499,978,981,123.5
    expect(unitPrice(4.35, 185_682)).toBe(149_980_067_728);
    expect(unitPrice(43.5, 107_208)).toBe(499_978_981_124);
    expect(unitPrice(4.35, 999_999)).toBe(4_350_000_000_000);
  });

  it('takes another exponent for the balance simulation, and 2 by default', () => {
    expect([0, 1, 2].map((n) => unitPrice(4, n, 1))).toEqual([4, 8, 12]);
    expect(unitPrice(4, 3, 1.5)).toBe(32);
    expect(unitPrice(4.35, 9, BALANCE.priceExponent)).toBe(unitPrice(4.35, 9));
  });

  it.each([0, -1, Number.NaN, Infinity])('exponent %s is not valid', (exponent) => {
    expect(() => unitPrice(4.35, 1, exponent)).toThrow(RangeError);
  });
});

describe('maxPurchase', () => {
  it.each([
    [0, 4, 0, 0],
    [0, 5, 1, 5],
    [0, 22, 1, 5],
    [0, 23, 2, 23],
    [0, 132, 3, 63],
    [0, 133, 4, 133],
    [4, 108, 0, 0],
    [4, 109, 1, 109],
    [4, 265, 1, 109],
    [4, 266, 2, 266],
  ])('TC-01-10 after %i purchases, %i eggs buy %i for %i', (bought, eggs, count, cost) => {
    expect(maxPurchase(4.35, bought, eggs, 50)).toEqual({ count, cost });
  });

  it('TC-01-10 10^18 eggs without a slot limit still returns', () => {
    expect(maxPurchase(4.35, 0, 1e18, Infinity)).toEqual({
      count: 883_507,
      cost: 999_997_061_554_796_900,
    });
  });

  it('passes the exponent on: 12 eggs buy 2 when the curve is linear', () => {
    expect(maxPurchase(4, 0, 12, 50, 1)).toEqual({ count: 2, cost: 12 });
  });

  it('rejects broken egg amounts and bases', () => {
    expect(() => maxPurchase(4.35, 0, Number.NaN, Infinity)).toThrow(RangeError);
    expect(() => maxPurchase(4.35, 0, Infinity, Infinity)).toThrow(RangeError);
    expect(() => maxPurchase(4.35, 0, -1, 50)).toThrow(RangeError);
    expect(() => maxPurchase(0, 0, 100, Infinity)).toThrow(RangeError);
  });
});
