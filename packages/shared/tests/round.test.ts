import { describe, expect, it, vi } from 'vitest';
import {
  autoMerge,
  buyMax,
  buyMaxAutoMerge,
  buyOne,
  clickValue,
  maxBuyCount,
  mergeUnits,
  newRound,
  nextPrice,
  seededRng,
  totalPower,
  type BonusRolls,
  type RoundState,
} from '../src/index.js';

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

/** A round with `chickens` Level 1 chickens (or explicit counts), `eggs` and `bought` purchases so far. */
function round(eggs: number, chickens: number | number[] = 1, bought = 0): RoundState {
  const counts = typeof chickens === 'number' ? [chickens, 0, 0, 0, 0, 0, 0, 0, 0, 0] : chickens;
  return { ...newRound(), eggs, chicken: { counts, bought } };
}

/** A round with `clickers` Level 1 clickers (or explicit counts) and `eggs`. */
function ring(eggs: number, clickers: number | number[], bought = 0): RoundState {
  const counts = typeof clickers === 'number' ? [clickers, 0, 0, 0, 0] : clickers;
  return { ...newRound(), eggs, clicker: { counts, bought } };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') Object.values(value).forEach(deepFreeze);
  return Object.freeze(value);
}

describe('buying', () => {
  it('TC-01-10 Max buys the same as pressing ×1 until it is disabled', () => {
    for (const eggs of [0, 4, 5, 63, 64, 1_000, 175_875]) {
      let pressed = round(eggs);
      for (
        let next = buyOne(pressed, 'chicken');
        next !== pressed;
        next = buyOne(pressed, 'chicken')
      ) {
        pressed = next;
      }
      expect(buyMax(round(eggs), 'chicken')).toEqual(pressed);
    }
  });

  it.each([
    ['chicken', round(175_875), 49],
    ['chicken', round(175_874), 48],
    ['chicken', round(1e18), 49],
    ['chicken', round(1e18, 48), 2],
    ['chicken', round(1e18, 50), 0],
    ['clicker', ring(1e18, 24), 1],
  ] as const)('TC-01-11 Max of a %s is limited by free slots', (kind, state, count) => {
    expect(maxBuyCount(state, kind).count).toBe(count);
  });

  it('passes a simulated price exponent through every buy action', () => {
    // Linear curve with base 4: 4, 8, 12, 16 …
    const state = round(24, 1, 1);
    expect(nextPrice(state, 'chicken', 4, 1)).toBe(8);
    expect(maxBuyCount(state, 'chicken', 4, 1)).toEqual({ count: 2, cost: 20 });
    expect(buyOne(state, 'chicken', 4, 1)).toEqual(round(16, 2, 2));
    expect(buyMax(state, 'chicken', 4, 1)).toEqual(round(4, 3, 3));
  });

  it('TC-01-12 buying one unit', () => {
    const poor = round(4);
    expect(buyOne(poor, 'chicken')).toBe(poor);
    expect(buyOne(round(5), 'chicken')).toEqual(round(0, 2, 1));
    expect(buyOne(ring(44, 0), 'clicker')).toEqual(ring(0, 1, 1));

    let state = round(133);
    for (let i = 0; i < 4; i++) state = buyOne(state, 'chicken');
    expect(state).toEqual(round(0, 5, 4));
    expect(nextPrice(state, 'chicken')).toBe(109);
  });

  it('TC-01-07 / TC-01-08 chickens and clickers count their own purchases', () => {
    const state = buyMax(round(63), 'chicken');
    expect(state.chicken.bought).toBe(3);
    expect(nextPrice(state, 'clicker')).toBe(44);
  });
});

describe('merging', () => {
  it('TC-01-13 merge turns 3 into 1 for free', () => {
    const before = round(10, 3, 2);
    const after = mergeUnits(before, 'chicken', 2);
    expect(after).toEqual(round(10, [0, 1, 0, 0, 0, 0, 0, 0, 0, 0], 2));
    expect(clickValue(before.chicken.counts, 1)).toBe(3);
    expect(clickValue(after.chicken.counts, 1)).toBe(4);
    expect(nextPrice(after, 'chicken')).toBe(40);

    const clickers = mergeUnits(ring(0, 3), 'clicker', 2);
    expect(totalPower('clicker', clickers.clicker.counts)).toBe(4);
  });

  it.each([
    [[6, 0], 2, [3, 1, 0]],
    [[7, 3], 3, [7, 0, 1]],
  ])('TC-01-14 %j merged to Level %i makes one triple only', (counts, level, after) => {
    const state = round(0, [...counts, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(mergeUnits(state, 'chicken', level).chicken.counts.slice(0, 3)).toEqual(after);
  });

  it.each([
    [[2, 0], 2],
    [[2, 1], 2],
    [[3, 0], 3],
    [[3, 0], 1],
  ])('TC-01-14 %j cannot be merged to Level %i', (counts, level) => {
    const state = round(0, [...counts, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(mergeUnits(state, 'chicken', level)).toBe(state);
  });

  it('TC-01-15 top levels cannot be merged', () => {
    const chickens = round(0, [0, 0, 0, 0, 0, 0, 0, 0, 3, 3]);
    expect(mergeUnits(chickens, 'chicken', 10).chicken.counts.slice(8)).toEqual([0, 4]);
    expect(mergeUnits(chickens, 'chicken', 11)).toBe(chickens);
    const clickers = ring(0, [0, 0, 0, 3, 3]);
    expect(mergeUnits(clickers, 'clicker', 5).clicker.counts).toEqual([0, 0, 0, 0, 4]);
    expect(mergeUnits(clickers, 'clicker', 6)).toBe(clickers);
  });

  it('TC-01-18 Level 1 units and merges needed per level', () => {
    for (let level = 2; level <= 10; level++) {
      let state = round(0, 3 ** (level - 1));
      let merges = 0;
      for (let l = 2; l <= level; l++) {
        for (
          let next = mergeUnits(state, 'chicken', l);
          next !== state;
          next = mergeUnits(state, 'chicken', l)
        ) {
          state = next;
          merges++;
        }
      }
      expect(state.chicken.counts[level - 1]).toBe(1);
      expect(merges).toBe((3 ** (level - 1) - 1) / 2);
    }
  });
});

describe.each([
  ['TC-01-16', 'chicken', round, 50, 'clicker'],
  ['TC-01-17', 'clicker', ring, 25, 'chicken'],
] as const)('%s %s slots', (_, kind, make, slots, other) => {
  it(`fills up to ${slots} and then stops buying`, () => {
    const almost = buyOne(make(1e9, slots - 1), kind);
    expect(almost[kind].counts[0]).toBe(slots);
    expect(maxBuyCount(almost, kind).count).toBe(0);

    const full = make(1e9, slots);
    expect(buyOne(full, kind)).toBe(full);
    expect(buyMax(full, kind)).toBe(full);
  });

  it('frees 2 slots with a merge so buying works again', () => {
    const merged = mergeUnits(make(1e9, slots), kind, 2);
    expect(maxBuyCount(merged, kind).count).toBe(2);
    expect(buyOne(merged, kind)).not.toBe(merged);
  });

  it(`a full ${kind} row does not block buying the other kind`, () => {
    expect(buyOne(make(1e9, slots), other)[other].bought).toBe(1);
  });
});

it('TC-01-19 actions do not change their input', () => {
  const state = deepFreeze(round(1_000, 6));
  expect(buyOne(state, 'chicken')).not.toBe(state);
  expect(buyOne(state, 'chicken')).toEqual(buyOne(state, 'chicken'));
  expect(buyMax(state, 'chicken')).toEqual(buyMax(state, 'chicken'));
  expect(mergeUnits(state, 'chicken', 2)).not.toBe(state);
  expect(state).toEqual(round(1_000, 6));

  const clickers = deepFreeze(ring(1_000, 6));
  expect(buyOne(clickers, 'clicker')).not.toBe(clickers);
  expect(mergeUnits(clickers, 'clicker', 2)).not.toBe(clickers);
  expect(clickers).toEqual(ring(1_000, 6));
});

describe('bonus units (§4.1)', () => {
  const lucky = { chance: 1, rng: () => 0.5 };
  const never = () => {
    throw new Error('rng must not be called');
  };

  it('buying: an extra Level 1 unit, and only one purchase counts for the price', () => {
    expect(buyOne(round(5), 'chicken', undefined, undefined, lucky)).toEqual(round(0, 3, 1));
    expect(buyOne(ring(44, 0), 'clicker', undefined, undefined, lucky)).toEqual(ring(0, 2, 1));
  });

  it('buying: no bonus without a free second slot', () => {
    expect(buyOne(round(1e9, 49), 'chicken', undefined, undefined, lucky).chicken.counts[0]).toBe(
      50,
    );
  });

  it('buying: the draw is rng() < chance, and chance 0 never calls the rng', () => {
    const rng = vi.fn(() => 0.3);
    expect(buyOne(round(5), 'chicken', undefined, undefined, { chance: 0.3, rng })).toEqual(
      round(0, 2, 1),
    );
    expect(buyOne(round(5), 'chicken', undefined, undefined, { chance: 0.31, rng })).toEqual(
      round(0, 3, 1),
    );
    const spy = vi.fn(() => 0);
    const same = buyOne(round(5), 'chicken', undefined, undefined, { chance: 0, rng: spy });
    expect(same).toEqual(buyOne(round(5), 'chicken'));
    expect(spy).not.toHaveBeenCalled();
    expect(buyOne(round(1), 'chicken', undefined, undefined, { chance: 1, rng: never })).toEqual(
      round(1),
    );
  });

  it('merging: 2 units of the level for 3 below, on a lucky draw only', () => {
    const state = round(0, [6, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(mergeUnits(state, 'chicken', 2, lucky).chicken.counts.slice(0, 3)).toEqual([3, 2, 0]);
    const rng = vi.fn(() => 0.5);
    expect(mergeUnits(state, 'chicken', 2, { chance: 0.5, rng }).chicken.counts[1]).toBe(1);
    const spy = vi.fn(() => 0);
    mergeUnits(state, 'chicken', 2, { chance: 0, rng: spy });
    expect(spy).not.toHaveBeenCalled();
    expect(mergeUnits(round(0, 2), 'chicken', 2, { chance: 1, rng: never }).chicken.counts[0]).toBe(
      2,
    );
  });
});

describe('autoMerge (§3.5)', () => {
  const pad = (counts: number[]) => [...counts, ...new Array<number>(10 - counts.length).fill(0)];

  it('merges everything it can, lowest level first, and chains upward', () => {
    const state = round(0, pad([7, 2, 2]), 3);
    const { state: after, merges } = autoMerge(state, 'chicken');
    expect(after.chicken.counts).toEqual(pad([1, 1, 0, 1]));
    expect(merges).toBe(4);
    expect(after.chicken.bought).toBe(3);
    expect(after.eggs).toBe(0);
  });

  it('gives the same result as pressing the Merge buttons lowest level first', () => {
    const start = round(0, pad([40, 4, 5, 2]));
    let pressed = start;
    for (let level = 2; level <= 10; level++) {
      for (let next = mergeUnits(pressed, 'chicken', level); next !== pressed;) {
        pressed = next;
        next = mergeUnits(pressed, 'chicken', level);
      }
    }
    expect(autoMerge(start, 'chicken').state).toEqual(pressed);
  });

  it('returns the same object and 0 merges when nothing can merge', () => {
    const state = round(0, pad([2, 2, 2]));
    expect(autoMerge(state, 'chicken')).toEqual({ state, merges: 0 });
    expect(autoMerge(state, 'chicken').state).toBe(state);
  });

  it('leaves the top level alone', () => {
    const chickens = round(0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 10]);
    expect(autoMerge(chickens, 'chicken').state).toBe(chickens);
    const clickers = ring(0, [0, 0, 0, 0, 7]);
    expect(autoMerge(clickers, 'clicker').merges).toBe(0);
  });

  it('works for clickers and does not change its input', () => {
    const clickers = deepFreeze(ring(0, [9, 0, 0, 0, 0]));
    expect(autoMerge(clickers, 'clicker').state.clicker.counts).toEqual([0, 0, 1, 0, 0]);
    expect(autoMerge(clickers, 'clicker').merges).toBe(4);
  });

  it('with bonus merges ends with more units than without', () => {
    const state = round(0, pad([27]));
    const plain = autoMerge(state, 'chicken').state;
    const lucky = autoMerge(state, 'chicken', { chance: 1, rng: () => 0 }).state;
    expect(totalPower('chicken', lucky.chicken.counts)).toBeGreaterThan(
      totalPower('chicken', plain.chicken.counts),
    );
  });
});

describe('buyMaxAutoMerge: Max with auto-merge (§3.6)', () => {
  const pad = (counts: number[]) => [...counts, ...new Array<number>(10 - counts.length).fill(0)];

  /** The Max button pressed as a player would with auto-merge: one purchase at a time, merging after each */
  function oneByOne(start: RoundState, kind: 'chicken' | 'clicker') {
    let state = start;
    let bought = 0;
    let merges = 0;
    for (;;) {
      const next = buyOne(state, kind);
      if (next === state) return { state, bought, merges };
      const merged = autoMerge(next, kind);
      state = merged.state;
      bought += 1;
      merges += merged.merges;
    }
  }

  it('buys, merges and buys again: the same as one purchase at a time', () => {
    for (const eggs of [5, 100, 3_000, 150_000]) {
      const start = round(eggs, pad([2, 1]), 1);
      expect(buyMaxAutoMerge(start, 'chicken')).toEqual(oneByOne(start, 'chicken'));
    }
    const clickers = ring(40_000, [1, 0, 0, 0, 0], 1);
    expect(buyMaxAutoMerge(clickers, 'clicker')).toEqual(oneByOne(clickers, 'clicker'));
  });

  it('is not limited by the free slots: 49 of 50 places taken, the eggs pay for more', () => {
    const start = round(1_000_000, pad([49]), 48);
    expect(buyMax(start, 'chicken').chicken.counts[0]).toBe(50);
    const result = buyMaxAutoMerge(start, 'chicken');
    expect(result.bought).toBeGreaterThan(1);
    expect(result).toEqual(oneByOne(start, 'chicken'));
    expect(result.state.eggs).toBeLessThan(1_000_000);
  });

  it('returns the purchases and the merges for the counters', () => {
    // 2 Level 1 chickens and the eggs for exactly one more: it makes a Level 2 chicken
    const { state, bought, merges } = buyMaxAutoMerge(round(5, pad([2])), 'chicken');
    expect(state.chicken.counts).toEqual(pad([0, 1]));
    expect(state.chicken.bought).toBe(1);
    expect(state.eggs).toBe(0);
    expect(bought).toBe(1);
    expect(merges).toBe(1);
  });

  it('fills the last place with a top-level unit: 24 of 25 clicker places taken by Level 5 (#526)', () => {
    // One unit fills the ring; then it buys the 80 more that make a Level 5 clicker (81 Level 1 units) at once
    const full = ring(1e12, [0, 0, 0, 0, 24]);
    const result = buyMaxAutoMerge(full, 'clicker');
    expect(result.bought).toBe(81);
    expect(result.state.clicker.counts).toEqual([0, 0, 0, 0, 25]);
    expect(result.state.clicker.bought).toBe(81);
  });

  it('returns the same state and 0 when nothing can be bought', () => {
    const noEggs = round(4, pad([1]));
    expect(buyMaxAutoMerge(noEggs, 'chicken')).toEqual({ state: noEggs, bought: 0, merges: 0 });
    expect(buyMaxAutoMerge(noEggs, 'chicken').state).toBe(noEggs);
    const clogged = ring(1e12, [0, 0, 0, 0, 25]);
    expect(buyMaxAutoMerge(clogged, 'clicker').state).toBe(clogged);
    expect(buyMaxAutoMerge(clogged, 'clicker').bought).toBe(0);
  });

  it('ends quickly with eggs for more than the 50 places can ever hold: every unit at the top level (#526, #529)', () => {
    // A full coop buys the units that merge and make room, so it never locks: ~10^6 purchases, all 50 at Level 10
    const result = buyMaxAutoMerge({ ...newRound(), eggs: 1e25 }, 'chicken');
    expect(result.state.chicken.counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 50]);
    expect(result.bought).toBeGreaterThan(500_000);
    expect(result.state.chicken.bought).toBe(result.bought);
    expect(buyMaxAutoMerge(result.state, 'chicken').bought).toBe(0);
    const clickers = buyMaxAutoMerge({ ...newRound(), eggs: 1e25 }, 'clicker');
    expect(clickers.state.clicker.counts).toEqual([0, 0, 0, 0, 25]);
  });

  it('does not change its input and rejects bad eggs like Max does', () => {
    const state = deepFreeze(round(150_000, pad([10, 1]), 3));
    expect(() => buyMaxAutoMerge(state, 'chicken')).not.toThrow();
    expect(() => buyMaxAutoMerge(round(NaN, 1), 'chicken')).toThrow(RangeError);
  });
});

describe('Max with the 2-for-1 chances (§4.1, PBI-19)', () => {
  const pad = (counts: number[]) => [...counts, ...new Array<number>(10 - counts.length).fill(0)];
  const lucky = { chance: 1, rng: () => 0.5 };

  /** One purchase at a time with the same draws: buy (second unit rolled by buyOne), then autoMerge */
  function oneByOne(start: RoundState, kind: 'chicken' | 'clicker', rolls: BonusRolls) {
    let state = start;
    let bought = 0;
    let merges = 0;
    for (;;) {
      const next = buyOne(state, kind, undefined, undefined, rolls.buy);
      if (next === state) return { state, bought, merges };
      const merged = autoMerge(next, kind, rolls.merge);
      state = merged.state;
      bought += 1;
      merges += merged.merges;
    }
  }

  it('without auto-merge each purchase rolls its own second unit and counts once for n', () => {
    // The eggs pay for 3 purchases (5 + 18 + 40), every one lucky: 3 purchases, 6 units
    const after = buyMax(round(63, 1), 'chicken', undefined, undefined, lucky);
    expect(after.chicken.counts[0]).toBe(7);
    expect(after.chicken.bought).toBe(3);
    expect(after.eggs).toBe(0);
    // The same eggs without the chance: 3 units
    expect(buyMax(round(63, 1), 'chicken').chicken.counts[0]).toBe(4);
  });

  it('buyMax without a chance, or with chance 0, takes the batch path and never calls the rng', () => {
    const spy = vi.fn(() => 0);
    const plain = buyMax(round(1_000, 1), 'chicken');
    expect(
      buyMax(round(1_000, 1), 'chicken', undefined, undefined, { chance: 0, rng: spy }),
    ).toEqual(plain);
    expect(spy).not.toHaveBeenCalled();
  });

  it('a bonus unit needs a free place: it can buy fewer purchases than the places and eggs allow', () => {
    // 45 of 50 places taken: 47, then 49, then the last place for a single unit, then it is full
    const after = buyMax(round(1e9, 45), 'chicken', undefined, undefined, lucky);
    expect(after.chicken.counts[0]).toBe(50);
    expect(after.chicken.bought).toBe(3);
    // The number the Max button shows is only an upper bound: the places alone would allow 5
    expect(maxBuyCount(round(1e9, 45), 'chicken').count).toBe(5);
  });

  it('with auto-merge it draws like buying one at a time and merging after each purchase', () => {
    const rolls = (seed: number): BonusRolls => {
      const rng = seededRng(seed);
      return { buy: { chance: 0.2, rng }, merge: { chance: 0.1, rng } };
    };
    for (const seed of [1, 2, 3, 42, 777]) {
      for (const eggs of [200, 5_000, 120_000]) {
        const start = round(eggs, pad([2, 1]), 1);
        expect(buyMaxAutoMerge(start, 'chicken', undefined, undefined, rolls(seed))).toEqual(
          oneByOne(start, 'chicken', rolls(seed)),
        );
      }
    }
    const clickers = ring(60_000, [1, 0, 0, 0, 0], 1);
    expect(buyMaxAutoMerge(clickers, 'clicker', undefined, undefined, rolls(9))).toEqual(
      oneByOne(clickers, 'clicker', rolls(9)),
    );
  });

  it('with auto-merge a lucky merge gives 2 units and a lucky purchase 2 units, for n only the purchase', () => {
    // 2 Level 1 and the eggs for exactly one purchase: 2 + 1 + 1 = 4 Level 1; the merge takes 3 and gives 2 Level 2
    const merged = buyMaxAutoMerge(round(5, pad([2])), 'chicken', undefined, undefined, {
      buy: lucky,
      merge: lucky,
    });
    expect(merged.state.chicken.counts).toEqual(pad([1, 2]));
    expect(merged.state.chicken.bought).toBe(1);
    expect(merged.bought).toBe(1);
    expect(merged.merges).toBe(1);
  });

  it('with no chance the auto-merge path is unchanged and calls no rng', () => {
    const spy = vi.fn(() => 0);
    const start = round(5_000, pad([2, 1]), 1);
    const plain = buyMaxAutoMerge(start, 'chicken');
    expect(
      buyMaxAutoMerge(start, 'chicken', undefined, undefined, {
        buy: { chance: 0, rng: spy },
        merge: { chance: 0, rng: spy },
      }),
    ).toEqual(plain);
    expect(spy).not.toHaveBeenCalled();
  });
});
