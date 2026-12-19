import { describe, expect, it } from 'vitest';
import {
  autoClickRate,
  comboFillAfterClick,
  comboFillAfterDecay,
  comboMultiplier,
  expectedClickMultiplier,
  feedPrices,
  feedReferenceIncome,
  levelForGoldenEggs,
  levelReward,
  levelRewardsBetweenXp,
  nextLevelXp,
  offlineEarnings,
  offlineTimeLimitSeconds,
  playerLevelFromXp,
  PRESTIGE_BONUS_PER_POINT,
  prestigeMultiplier,
  prestigePointsAvailable,
  totalPrestigePoints,
  upgradeTierCost,
  xpProgress,
} from '../src/progression.ts';

function close(actual: number, expected: number): void {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.max(1, Math.abs(expected)) * 1e-12);
}

describe('XP and player levels (§5.1)', () => {
  const table = [
    [2, 1_000, 2],
    [3, 3_000, 4],
    [4, 9_000, 8],
    [5, 27_000, 16],
    [10, 6_561_000, 512],
    [15, 1_594_323_000, 16_384],
    [20, 387_420_489_000, 524_288],
  ];

  for (const [level, xp, reward] of table) {
    it(`matches level ${level}, its reward and both sides of its XP threshold`, () => {
      expect(nextLevelXp(level - 1)).toBe(xp);
      expect(playerLevelFromXp(xp - 1)).toBe(level - 1);
      expect(playerLevelFromXp(xp)).toBe(level);
      expect(playerLevelFromXp(xp + 1)).toBe(level);
      expect(levelReward(level)).toBe(reward);
    });
  }

  it('starts at level 1 and supports XP beyond 10^18', () => {
    expect(playerLevelFromXp(0)).toBe(1);
    expect(playerLevelFromXp(999.9)).toBe(1);
    expect(playerLevelFromXp(1e20)).toBe(37);
  });

  it('awards all crossed levels once, without a starting-level reward', () => {
    expect(levelRewardsBetweenXp(0, 9_000)).toBe(14);
    expect(levelRewardsBetweenXp(1_000, 9_000)).toBe(12);
    expect(levelRewardsBetweenXp(9_000, 9_000)).toBe(0);
    expect(levelRewardsBetweenXp(0, 999)).toBe(0);
    expect(() => levelRewardsBetweenXp(9_000, 1_000)).toThrow(RangeError);
  });

  it('rejects invalid XP and levels', () => {
    for (const xp of [-1, NaN, Infinity, -Infinity]) {
      expect(() => playerLevelFromXp(xp)).toThrow(RangeError);
    }

    expect(() => nextLevelXp(0)).toThrow(RangeError);
    expect(() => nextLevelXp(1.5)).toThrow(RangeError);
    expect(() => levelReward(0)).toThrow(RangeError);
    expect(() => levelReward(1.5)).toThrow(RangeError);
    expect(() => levelRewardsBetweenXp(-1, 100)).toThrow(RangeError);
    expect(() => levelRewardsBetweenXp(0, NaN)).toThrow(RangeError);
  });
});

it('calculates lifetime prestige points at known XP thresholds', () => {
  expect(totalPrestigePoints(0, 100)).toBe(0);
  expect(totalPrestigePoints(100, 100)).toBe(10);
  expect(totalPrestigePoints(400, 100)).toBe(20);
  expect(totalPrestigePoints(120, 100)).toBe(10);
});
describe('xpProgress: level display and XP bar (§5.1)', () => {
  it.each([
    [0, { level: 1, levelXp: 0, nextLevelXp: 1_000, fraction: 0 }],
    [500, { level: 1, levelXp: 0, nextLevelXp: 1_000, fraction: 0.5 }],
    [1_000, { level: 2, levelXp: 1_000, nextLevelXp: 3_000, fraction: 0 }],
    [2_999, { level: 2, levelXp: 1_000, nextLevelXp: 3_000, fraction: 0.9995 }],
    [6_000, { level: 3, levelXp: 3_000, nextLevelXp: 9_000, fraction: 0.5 }],
    [6_561_000, { level: 10, levelXp: 6_561_000, nextLevelXp: 19_683_000, fraction: 0 }],
  ])('%i XP', (xp, expected) => {
    expect(xpProgress(xp)).toEqual(expected);
  });

  it('stays below a full bar and agrees with playerLevelFromXp for big amounts', () => {
    for (const xp of [1e9, 1.23e15, 1.23e36]) {
      const progress = xpProgress(xp);
      expect(progress.level).toBe(playerLevelFromXp(xp));
      expect(progress.fraction).toBeGreaterThanOrEqual(0);
      expect(progress.fraction).toBeLessThan(1);
    }
  });

  it('stays below a full bar one floating-point step below a threshold', () => {
    for (const level of [1, 2, 10, 40, 70]) {
      const threshold = nextLevelXp(level);
      const below = threshold - threshold * Number.EPSILON;
      expect(below).toBeLessThan(threshold);
      expect(xpProgress(below).level).toBe(level);
      expect(xpProgress(below).fraction).toBeLessThan(1);
      expect(xpProgress(threshold)).toMatchObject({ level: level + 1, fraction: 0 });
    }
  });

  it('rejects negative XP', () => {
    expect(() => xpProgress(-1)).toThrow(RangeError);
  });
});

describe('prestige (§4.2)', () => {
  it('throws when the scaled XP calculation overflows', () => {
    expect(() => totalPrestigePoints(Number.MAX_VALUE, 1)).toThrow(RangeError);
  });

  it('throws when the prestige point estimate exceeds safe integers', () => {
    expect(() => totalPrestigePoints(1, Number.MIN_VALUE)).toThrow(RangeError);
  });

  it('grants only newly earned points and prevents duplicate rewards', () => {
    expect(prestigePointsAvailable(400, 100, 10)).toBe(10);
    expect(prestigePointsAvailable(120, 100, 10)).toBe(0);
    expect(prestigePointsAvailable(100, 100, 20)).toBe(0);
    expect(prestigePointsAvailable(400, 100, 20)).toBe(0);
  });

  it('keeps exact square-ratio boundaries at the full point reward', () => {
    expect(totalPrestigePoints(18, 2)).toBe(30);
    expect(totalPrestigePoints(490, 10)).toBe(70);
  });

  it('calculates the prestige multiplier', () => {
    // 1 + 0.075 × points (§4.2; 7.5 % per point, set in #142)
    expect(prestigeMultiplier(0)).toBe(1);
    expect(prestigeMultiplier(10)).toBe(1.75);
    expect(prestigeMultiplier(20)).toBe(2.5);
    expect(prestigeMultiplier(4)).toBe(1.3);
    expect(prestigeMultiplier(10, 0.1)).toBe(2);
  });

  it('takes the bonus per point as an argument and defaults to PRESTIGE_BONUS_PER_POINT', () => {
    expect(prestigeMultiplier(10, 0.2)).toBe(3);
    expect(prestigeMultiplier(10, 0)).toBe(1);
    expect(prestigeMultiplier(10, PRESTIGE_BONUS_PER_POINT)).toBe(prestigeMultiplier(10));
  });

  it.each([-0.1, NaN, Infinity])('rejects a bonus per point of %s', (bonus) => {
    expect(() => prestigeMultiplier(10, bonus)).toThrow(RangeError);
  });

  it('rejects invalid prestige inputs, including fractional pointsTaken', () => {
    expect(() => totalPrestigePoints(-1, 100)).toThrow(RangeError);
    expect(() => totalPrestigePoints(100, 0)).toThrow(RangeError);
    expect(() => totalPrestigePoints(100, -1)).toThrow(RangeError);
    expect(() => totalPrestigePoints(100, Infinity)).toThrow(RangeError);
    expect(() => prestigePointsAvailable(100, 100, -1)).toThrow(RangeError);
    expect(() => prestigePointsAvailable(100, 100, 1.5)).toThrow(RangeError);
    expect(() => prestigePointsAvailable(100, 100, NaN)).toThrow(RangeError);
    expect(() => prestigeMultiplier(-1)).toThrow(RangeError);
    expect(() => prestigeMultiplier(1.5)).toThrow(RangeError);
  });
});

describe('levelForGoldenEggs (§5.1)', () => {
  it('is the lowest player level whose rewards add up to the golden eggs', () => {
    expect(levelForGoldenEggs(0)).toBe(1);
    expect(levelForGoldenEggs(1)).toBe(2);
    expect(levelForGoldenEggs(2)).toBe(2);
    expect(levelForGoldenEggs(3)).toBe(3);
    expect(levelForGoldenEggs(6)).toBe(3);
    expect(levelForGoldenEggs(7)).toBe(4);
  });

  it('agrees with levelRewardsBetweenXp for a large amount', () => {
    const level = levelForGoldenEggs(5_000_000);
    expect(levelRewardsBetweenXp(0, nextLevelXp(level - 1))).toBeGreaterThanOrEqual(5_000_000);
    expect(levelRewardsBetweenXp(0, nextLevelXp(level - 2))).toBeLessThan(5_000_000);
  });

  it.each([-1, NaN, Infinity])('rejects %s golden eggs', (eggs) => {
    expect(() => levelForGoldenEggs(eggs)).toThrow(RangeError);
  });
});

describe('upgrade costs (§4.1)', () => {
  it('doubles each tier, permits the last tier and blocks tiers above the cap', () => {
    expect(upgradeTierCost(3, 1, 8)).toBe(3);
    expect(upgradeTierCost(3, 2, 8)).toBe(6);
    expect(upgradeTierCost(3, 8, 8)).toBe(384);
    expect(upgradeTierCost(3, 9, 8)).toBeNull();
    expect(upgradeTierCost(50, 1, 1)).toBe(50);
    expect(upgradeTierCost(50, 2, 1)).toBeNull();
    expect(upgradeTierCost(0, 1, 8)).toBe(0);
  });

  it('rejects invalid costs and tier values', () => {
    expect(() => upgradeTierCost(-1, 1, 8)).toThrow(RangeError);
    expect(() => upgradeTierCost(NaN, 1, 8)).toThrow(RangeError);
    expect(() => upgradeTierCost(1, 0, 8)).toThrow(RangeError);
    expect(() => upgradeTierCost(1, 1.5, 8)).toThrow(RangeError);
    expect(() => upgradeTierCost(1, 1, 0)).toThrow(RangeError);
    expect(() => upgradeTierCost(1, 1, 1.5)).toThrow(RangeError);
  });
});

describe('clicks and expected click multiplier (§§3.1, 3.7)', () => {
  it('calculates automatic click rate', () => {
    expect(autoClickRate(20, 10)).toBe(2);
    expect(autoClickRate(1_280, 5)).toBe(256);
    expect(autoClickRate(0, 10)).toBe(0);
  });

  it('calculates independent critical and double-click outcomes', () => {
    close(expectedClickMultiplier(0.1, 5, 0), 1.4);
    close(expectedClickMultiplier(0.1, 5, 0.2), 1.68);
    expect(expectedClickMultiplier(0, 5, 0)).toBe(1);
    expect(expectedClickMultiplier(1, 5, 1)).toBe(10);
  });

  it('rejects invalid click rates, intervals and probabilities', () => {
    expect(() => autoClickRate(-1, 10)).toThrow(RangeError);
    expect(() => autoClickRate(1, 0)).toThrow(RangeError);
    expect(() => autoClickRate(1, -1)).toThrow(RangeError);
    expect(() => autoClickRate(1, Infinity)).toThrow(RangeError);
    expect(() => expectedClickMultiplier(-0.1, 5, 0)).toThrow(RangeError);
    expect(() => expectedClickMultiplier(1.1, 5, 0)).toThrow(RangeError);
    expect(() => expectedClickMultiplier(0, 0.5, 0)).toThrow(RangeError);
    expect(() => expectedClickMultiplier(0, 5, -1)).toThrow(RangeError);
    expect(() => expectedClickMultiplier(0, 5, 1.1)).toThrow(RangeError);
  });
});

describe('offline earnings (§5.2)', () => {
  const input = {
    clickValue: 10,
    totalClickerPower: 20,
    intervalSeconds: 10,
    criticalChance: 0.1,
    criticalMultiplier: 5,
    doubleClickChance: 0.2,
    elapsedSeconds: 100,
    offlineUpgradeTier: 0,
  };

  it('calculates expected offline earnings', () => {
    close(offlineEarnings(input), 3_360);
  });

  it('caps offline time from 4 to 12 hours', () => {
    for (let tier = 0; tier <= 8; tier += 1) {
      expect(offlineTimeLimitSeconds(tier)).toBe((4 + tier) * 3_600);
    }

    expect(offlineTimeLimitSeconds(8)).toBe(43_200);
    expect(() => offlineTimeLimitSeconds(9)).toThrow(RangeError);

    close(offlineEarnings({ ...input, elapsedSeconds: 100_000 }), 33.6 * 14_400);
    close(
      offlineEarnings({ ...input, elapsedSeconds: 100_000, offlineUpgradeTier: 8 }),
      33.6 * 43_200,
    );
  });

  it('supports fractional elapsed time and gives nothing without clickers or elapsed time', () => {
    close(offlineEarnings({ ...input, elapsedSeconds: 0.25 }), 8.4);
    expect(offlineEarnings({ ...input, elapsedSeconds: 0 })).toBe(0);
    expect(offlineEarnings({ ...input, totalClickerPower: 0 })).toBe(0);
  });

  it('rejects invalid click value, time and upgrade tiers', () => {
    expect(() => offlineEarnings({ ...input, clickValue: -1 })).toThrow(RangeError);
    expect(() => offlineEarnings({ ...input, elapsedSeconds: -1 })).toThrow(RangeError);
    expect(() => offlineEarnings({ ...input, offlineUpgradeTier: -1 })).toThrow(RangeError);
    expect(() => offlineEarnings({ ...input, offlineUpgradeTier: 1.5 })).toThrow(RangeError);
    expect(() => offlineEarnings({ ...input, offlineUpgradeTier: 9 })).toThrow(RangeError);
    expect(() => offlineEarnings({ ...input, intervalSeconds: 0 })).toThrow(RangeError);
  });
});

describe('combo (§3.2)', () => {
  it('interpolates combo between 1 and its cap', () => {
    expect(comboMultiplier(0)).toBe(1);
    expect(comboMultiplier(0.5)).toBe(1.5);
    expect(comboMultiplier(1)).toBe(2);
    close(comboMultiplier(0.5, 2.4), 1.7);
    expect(comboMultiplier(1, 2.4)).toBe(2.4);
  });

  it('rejects invalid fill and cap values', () => {
    expect(() => comboMultiplier(-0.1)).toThrow(RangeError);
    expect(() => comboMultiplier(1.1)).toThrow(RangeError);
    expect(() => comboMultiplier(0.5, 0.9)).toThrow(RangeError);
    expect(() => comboMultiplier(0, Infinity)).toThrow(RangeError);
  });
});

describe('feeds (§3.8)', () => {
  it('calculates reference income and all three feed prices', () => {
    const rate = autoClickRate(20, 10);
    const referenceIncome = feedReferenceIncome(10, rate);

    expect(referenceIncome).toBe(70);
    expect(feedPrices(referenceIncome)).toEqual({
      corn: 1_400,
      worm: 5_600,
      mystery: 14_700,
    });
    expect(feedReferenceIncome(10, 0)).toBe(50);
    expect(feedPrices(0)).toEqual({ corn: 0, worm: 0, mystery: 0 });
  });

  it('rejects invalid income inputs', () => {
    expect(() => feedReferenceIncome(-1, 0)).toThrow(RangeError);
    expect(() => feedReferenceIncome(1, -1)).toThrow(RangeError);
    expect(() => feedPrices(-1)).toThrow(RangeError);
    expect(() => feedPrices(NaN)).toThrow(RangeError);
  });
});

describe('combo fill (§3.2)', () => {
  it('rises by the fill per click and stops at 1', () => {
    expect(comboFillAfterClick(0.5, 0.05)).toBeCloseTo(0.55, 12);
    expect(comboFillAfterClick(0.98, 0.05)).toBe(1);
  });

  it('falls by the decay per second and stops at 0', () => {
    expect(comboFillAfterDecay(0.5, 1, 0.2)).toBeCloseTo(0.3, 12);
    expect(comboFillAfterDecay(0.5, 2.5, 0.2)).toBe(0);
  });

  it('refuses NaN, negative and out-of-range input', () => {
    expect(() => comboFillAfterClick(NaN, 0.05)).toThrow(RangeError);
    expect(() => comboFillAfterClick(1.1, 0.05)).toThrow(RangeError);
    expect(() => comboFillAfterClick(0.5, -0.05)).toThrow(RangeError);
    expect(() => comboFillAfterDecay(-0.1, 1, 0.2)).toThrow(RangeError);
    expect(() => comboFillAfterDecay(0.5, -1, 0.2)).toThrow(RangeError);
    expect(() => comboFillAfterDecay(0.5, 1, NaN)).toThrow(RangeError);
  });
});
