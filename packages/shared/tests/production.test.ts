import { describe, expect, it } from 'vitest';
import {
  acceptManualClick,
  autoClick,
  clickValue,
  highestLevel,
  manualClick,
  rollClick,
  totalPower,
  unitPower,
  type ClickStats,
  type Rng,
} from '../src/index.js';

/** Returns the given values in order and counts the calls. */
function sequence(...values: number[]): Rng & { calls: number } {
  const rng = Object.assign(() => values[rng.calls++] ?? 0, { calls: 0 });
  return rng;
}

/** Stats that make the critical hit and the double click certain (1) or impossible (0). */
function luck(critical: boolean, double: boolean, critMultiplier: number): ClickStats {
  return { critChance: critical ? 1 : 0, critMultiplier, doubleChance: double ? 1 : 0 };
}

/** A coop with the given number of chickens per level (index 0 is Level 1). */
function coop(...counts: number[]): number[] {
  return [...counts, ...new Array<number>(10 - counts.length).fill(0)];
}

describe('levels', () => {
  it.each([
    [1, 1],
    [2, 4],
    [3, 16],
    [4, 64],
    [5, 256],
    [6, 1_024],
    [7, 4_096],
    [8, 16_384],
    [9, 65_536],
    [10, 262_144],
  ])('TC-01-01 a Level %i chicken lays %i eggs per click', (level, eggs) => {
    expect(unitPower('chicken', level)).toBe(eggs);
  });

  it.each([0, 11, 2.5])('TC-01-01 chicken level %s is not valid', (level) => {
    expect(() => unitPower('chicken', level)).toThrow(RangeError);
  });

  it('TC-01-06 clicker power per level', () => {
    expect([1, 2, 3, 4, 5].map((l) => unitPower('clicker', l))).toEqual([1, 4, 16, 64, 256]);
    expect(() => unitPower('clicker', 6)).toThrow(RangeError);
    expect(totalPower('clicker', [0, 0, 0, 0, 25])).toBe(6_400);
  });

  it('highestLevel is the top level with a unit, 0 when there is none', () => {
    expect(highestLevel([0, 0, 0])).toBe(0);
    expect(highestLevel([1, 0, 0])).toBe(1);
    expect(highestLevel([2, 0, 1, 0])).toBe(3);
    expect(highestLevel(coop(0, 0, 0, 0, 0, 0, 0, 0, 0, 1))).toBe(10);
  });
});

describe('click value', () => {
  it.each([
    ['1 × L1 (start of a round)', coop(1), 1, 1],
    ['3 × L1', coop(3), 1, 3],
    ['1 × L1 + 1 × L3', coop(1, 0, 1), 1, 17],
    ['2 of every level', new Array<number>(10).fill(2), 1, 699_050],
    ['50 × L10 (full coop)', coop(0, 0, 0, 0, 0, 0, 0, 0, 0, 50), 1, 13_107_200],
    ['3 × L1 + 1 × L2', coop(3, 1), 1.5, 10.5],
    ['1 × L1', coop(1), 2, 2],
  ])('TC-01-02 T of %s with prestige multiplier %s', (_, chickens, prestige, expected) => {
    expect(clickValue(chickens, prestige)).toBe(expected);
  });

  it.each([
    [1, 1, false, false, 20],
    [1.5, 1, false, false, 30],
    [1.5, 2, false, false, 60],
    [1.5, 2, true, false, 180],
    [1.5, 2, false, true, 120],
    [1.5, 2, true, true, 360],
  ])(
    'TC-01-03 manual click: combo %s, feed %s, critical %s, double %s → %i eggs',
    (combo, feed, critical, double, eggs) => {
      expect(manualClick(20, combo, feed, luck(critical, double, 3), sequence()).eggs).toBe(eggs);
    },
  );

  it.each([
    [1, 1, false, false, 20],
    [3, 1, false, false, 320],
    [3, 2, false, false, 640],
    [3, 2, true, false, 1_280],
    [3, 2, false, true, 1_280],
    [3, 2, true, true, 2_560],
    [5, 1, false, false, 5_120],
  ])(
    'TC-01-05 auto-click: Level %i clicker, feed %s, critical %s, double %s → %i eggs',
    (level, feed, critical, double, eggs) => {
      expect(autoClick(20, level, feed, luck(critical, double, 2), sequence()).eggs).toBe(eggs);
    },
  );
});

describe('TC-01-04 critical hit and double click use the passed-in rng', () => {
  it('chance 0 never hits, chance 1 always hits', () => {
    expect(rollClick(1, luck(false, false, 3), sequence(0, 0))).toMatchObject({
      critical: false,
      double: false,
    });
    expect(rollClick(1, luck(true, true, 3), sequence(0.999999, 0.999999))).toMatchObject({
      critical: true,
      double: true,
    });
  });

  it('hits when rng() < chance', () => {
    const quarter = { critChance: 0.25, critMultiplier: 3, doubleChance: 0.25 };
    expect(rollClick(1, quarter, sequence(0.2499, 0.2499))).toMatchObject({
      critical: true,
      double: true,
    });
    expect(rollClick(1, quarter, sequence(0.25, 0.25))).toMatchObject({
      critical: false,
      double: false,
    });
  });

  it('critical and double are two separate draws, critical first', () => {
    expect(rollClick(10, luck(true, false, 3), sequence())).toEqual({
      eggs: 30,
      critical: true,
      double: false,
    });
    expect(rollClick(10, luck(false, true, 3), sequence())).toEqual({
      eggs: 20,
      critical: false,
      double: true,
    });

    const half = { critChance: 0.5, critMultiplier: 3, doubleChance: 0.5 };
    expect(rollClick(10, half, sequence(0.1, 0.9))).toMatchObject({
      critical: true,
      double: false,
    });
    expect(rollClick(10, half, sequence(0.9, 0.1))).toMatchObject({
      critical: false,
      double: true,
    });
  });

  it.each([
    ['0', luck(false, false, 3)],
    ['1', luck(true, true, 3)],
  ])('calls the rng exactly 2 times when the chances are %s', (_, stats) => {
    const rng = sequence();
    rollClick(1, stats, rng);
    expect(rng.calls).toBe(2);
  });

  it('gives the same yield for the same rng sequence', () => {
    const stats = { critChance: 0.3, critMultiplier: 3, doubleChance: 0.6 };
    const first = manualClick(20, 1.5, 2, stats, sequence(0.2, 0.5));
    expect(manualClick(20, 1.5, 2, stats, sequence(0.2, 0.5))).toEqual(first);
  });
});

describe('acceptManualClick', () => {
  it('counts at most 20 manual clicks in any one-second window', () => {
    let recent: readonly number[] = [];
    for (let i = 0; i < 20; i++) {
      const result = acceptManualClick(recent, i * 10);
      expect(result.accepted).toBe(true);
      recent = result.recent;
    }
    expect(acceptManualClick(recent, 500).accepted).toBe(false);
    // The first click (t = 0) leaves the window at t = 1000
    expect(acceptManualClick(recent, 1000).accepted).toBe(true);
  });
});
