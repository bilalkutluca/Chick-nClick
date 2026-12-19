import { describe, expect, it } from 'vitest';
import {
  BALANCE,
  BASE_UPGRADE_IDS,
  BASE_STATS,
  UPGRADES,
  UPGRADE_IDS,
  buyUpgrade,
  newPlayerProgress,
  nextUpgradeCost,
  noUpgrades,
  offlineTimeLimitSeconds,
  upgradeEffects,
  upgradesCost,
  type UpgradeId,
  type UpgradeTable,
  type UpgradeTiers,
} from '../src/index.js';

const at = (id: UpgradeId, tier: number): UpgradeTiers => ({ ...noUpgrades(), [id]: tier });
const atCap = (): UpgradeTiers =>
  Object.fromEntries(UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier])) as UpgradeTiers;
const rich = (goldenEggs: number) => ({ ...newPlayerProgress(), goldenEggs });

describe('the upgrade list (§4.1)', () => {
  it('preserves the 17 original upgrades before the three late branches', () => {
    expect(BASE_UPGRADE_IDS).toHaveLength(17);
    expect(UPGRADE_IDS.slice(0, 17)).toEqual(BASE_UPGRADE_IDS);
    expect(UPGRADE_IDS).toHaveLength(20);
    expect(new Set(UPGRADE_IDS).size).toBe(20);
    expect(Object.keys(UPGRADES).sort()).toEqual([...UPGRADE_IDS].sort());
    expect(UPGRADE_IDS[0]).toBe('manualCritChance');
    expect(UPGRADE_IDS[16]).toBe('offlineLimit');
  });

  it('has 4 manual, 4 auto-clicker, 4 buying, 4 merging and 1 offline upgrade', () => {
    const count = (area: string) => UPGRADE_IDS.filter((id) => UPGRADES[id].area === area).length;
    expect(['manual', 'clicker', 'buying', 'merging', 'offline'].map(count)).toEqual([
      4, 4, 4, 4, 1,
    ]);
  });

  it.each(UPGRADE_IDS)('%s has a positive cost and a whole tier cap', (id) => {
    expect(UPGRADES[id].baseCost).toBeGreaterThan(0);
    expect(Number.isInteger(UPGRADES[id].maxTier)).toBe(true);
    expect(UPGRADES[id].maxTier).toBeGreaterThanOrEqual(1);
  });

  it('keeps the numbers the design doc fixes', () => {
    const capped = upgradeEffects(atCap());
    expect(capped.clickerIntervalSeconds).toBe(5);
    expect(offlineTimeLimitSeconds(capped.offlineTier)).toBe(12 * 3600);
    expect(upgradeEffects(at('comboCap', 1)).comboCap).toBeCloseTo(2.1, 10);
    expect(UPGRADES.chickenAutoMerge.maxTier).toBe(1);
    expect(UPGRADES.clickerAutoMerge.maxTier).toBe(1);
  });
});

describe('upgradeEffects', () => {
  it('without upgrades is the base: no chances, no auto-merge, the price bases of BALANCE', () => {
    expect(upgradeEffects(noUpgrades())).toEqual({
      manual: BASE_STATS.manual,
      auto: BASE_STATS.auto,
      comboCap: BASE_STATS.comboCap,
      clickerIntervalSeconds: BASE_STATS.clickerIntervalSeconds,
      priceBase: { chicken: BALANCE.chicken.priceBase, clicker: BALANCE.clicker.priceBase },
      doubleBuyChance: { chicken: 0, clicker: 0 },
      doubleMergeChance: { chicken: 0, clicker: 0 },
      autoMerge: { chicken: false, clicker: false },
      offlineTier: 0,
    });
  });

  it.each(BASE_UPGRADE_IDS)('tier 1 of %s changes only its own effect', (id) => {
    const zero = upgradeEffects(noUpgrades()) as unknown as Record<string, unknown>;
    const one = upgradeEffects(at(id, 1)) as unknown as Record<string, unknown>;
    const changed = Object.keys(zero).filter(
      (key) => JSON.stringify(zero[key]) !== JSON.stringify(one[key]),
    );
    expect(changed).toHaveLength(1);
  });

  it('keeps every chance at most 1, the interval and prices above 0 with everything bought', () => {
    const e = upgradeEffects(atCap());
    const chances = [
      e.manual.critChance,
      e.manual.doubleChance,
      e.auto.critChance,
      e.auto.doubleChance,
      ...Object.values(e.doubleBuyChance),
      ...Object.values(e.doubleMergeChance),
    ];
    chances.forEach((c) => expect(c).toBeLessThanOrEqual(1));
    expect(e.clickerIntervalSeconds).toBeGreaterThan(0);
    expect(e.priceBase.chicken).toBeGreaterThan(0);
    expect(e.priceBase.clicker).toBeGreaterThan(0);
    expect(e.autoMerge).toEqual({ chicken: true, clicker: true });
  });

  it('honours a given base and table', () => {
    const table: UpgradeTable = {
      ...UPGRADES,
      manualCritChance: { ...UPGRADES.manualCritChance, perTier: 0.5 },
    };
    const base = { ...BASE_STATS, manual: { ...BASE_STATS.manual, critChance: 0.1 } };
    expect(upgradeEffects(at('manualCritChance', 1), base, table).manual.critChance).toBeCloseTo(
      0.6,
      10,
    );
  });

  it.each([-1, 1.5, 11])('refuses tier %s', (tier) => {
    expect(() => upgradeEffects(at('manualCritChance', tier))).toThrow(RangeError);
  });

  it('refuses a chance that ends above 1', () => {
    const table: UpgradeTable = {
      ...UPGRADES,
      chickenDoubleBuy: { ...UPGRADES.chickenDoubleBuy, perTier: 0.6 },
    };
    expect(() => upgradeEffects(at('chickenDoubleBuy', 2), BASE_STATS, table)).toThrow(RangeError);
  });
});

describe('buying upgrades with golden eggs', () => {
  it('prices tier k at base × 2^(k−1) and stops at the cap', () => {
    const base = UPGRADES.manualCritChance.baseCost;
    expect(nextUpgradeCost(noUpgrades(), 'manualCritChance')).toBe(base);
    expect(nextUpgradeCost(at('manualCritChance', 2), 'manualCritChance')).toBe(4 * base);
    expect(nextUpgradeCost(atCap(), 'manualCritChance')).toBeNull();
  });

  it('takes the price and raises only that tier', () => {
    const base = UPGRADES.manualCritChance.baseCost;
    const once = buyUpgrade(rich(100), 'manualCritChance');
    expect(once.goldenEggs).toBe(100 - base);
    expect(once.upgrades).toEqual(at('manualCritChance', 1));
    expect(buyUpgrade(once, 'manualCritChance').goldenEggs).toBe(100 - 3 * base);
  });

  it('returns the same object when short of golden eggs or at the cap', () => {
    const poor = rich(1);
    expect(buyUpgrade(poor, 'manualCritChance')).toBe(poor);
    const capped = { ...rich(1e9), upgrades: atCap() };
    expect(buyUpgrade(capped, 'manualCritChance')).toBe(capped);
  });

  it('does not change its input', () => {
    const player = Object.freeze({ ...rich(100), upgrades: Object.freeze(noUpgrades()) });
    expect(buyUpgrade(player, 'comboCap').upgrades.comboCap).toBe(1);
    expect(player.upgrades.comboCap).toBe(0);
  });

  it('keeps golden eggs left + spent equal to what the player had', () => {
    const buys: UpgradeId[] = [
      'comboCap',
      'comboCap',
      'clickerInterval',
      'chickenDiscount',
      'comboCap',
    ];
    const player = buys.reduce((p, id) => buyUpgrade(p, id), rich(500));
    expect(player.goldenEggs).toBeLessThan(500);
    expect(player.goldenEggs + upgradesCost(player.upgrades)).toBe(500);
  });

  it('adds up a table with two entries as Σ base × (2^max − 1)', () => {
    const table = {
      ...UPGRADES,
      comboCap: { ...UPGRADES.comboCap, baseCost: 3, maxTier: 4 },
      clickerInterval: { ...UPGRADES.clickerInterval, baseCost: 5, maxTier: 3 },
    };
    const tiers = { ...noUpgrades(), comboCap: 4, clickerInterval: 3 };
    expect(upgradesCost(tiers, table)).toBe(3 * 15 + 5 * 7);
  });

  it.each([-1, 1.5, 11, Number.NaN, 1e9])('refuses to add up tier %s', (tier) => {
    expect(() => upgradesCost(at('comboCap', tier))).toThrow(RangeError);
    expect(() => nextUpgradeCost(at('comboCap', tier), 'comboCap')).toThrow(RangeError);
  });

  it('never buys with a golden-egg balance that is not a number', () => {
    const corrupt = rich(Number.NaN);
    expect(buyUpgrade(corrupt, 'comboCap')).toBe(corrupt);
  });
});

describe('effect values', () => {
  it('adds the step per tier to the start value', () => {
    const effects = upgradeEffects({ ...at('manualCritChance', 3), manualCritMultiplier: 2 });
    expect(effects.manual.critChance).toBeCloseTo(BASE_STATS.manual.critChance + 0.03);
    expect(effects.manual.critMultiplier).toBe(BASE_STATS.manual.critMultiplier + 1);
  });

  it('shrinks only the price base with a discount (§3.6)', () => {
    const effects = upgradeEffects(at('chickenDiscount', 5));
    expect(effects.priceBase.chicken).toBeCloseTo(BALANCE.chicken.priceBase * 0.9);
    expect(effects.priceBase.clicker).toBe(BALANCE.clicker.priceBase);
  });

  it('refuses a discount of 100 % and an interval of 0', () => {
    const table: UpgradeTable = {
      ...UPGRADES,
      chickenDiscount: { ...UPGRADES.chickenDiscount, perTier: 0.5 },
      clickerInterval: { ...UPGRADES.clickerInterval, perTier: -1 },
    };
    expect(() => upgradeEffects(at('chickenDiscount', 2), BASE_STATS, table)).toThrow(RangeError);
    expect(() => upgradeEffects(at('clickerInterval', 10), BASE_STATS, table)).toThrow(RangeError);
  });

  it('keeps the shared start stats frozen', () => {
    expect(Object.isFrozen(BASE_STATS)).toBe(true);
    expect(Object.isFrozen(BASE_STATS.manual)).toBe(true);
  });
});
