import { describe, expect, it } from 'vitest';
import { applyOfflineEarnings, autoIncomePerSecond, upgradeTiersOf } from '../src/offline.ts';
import { levelRewardsBetweenXp } from '../src/progression.ts';
import { newSave, type SaveGame } from '../src/save.ts';

const HOUR = 60 * 60 * 1000;
/** One Level 1 auto-clicker clicks every 10 s; its expected click is (1 + 0.05 × (3 − 1)) × (1 + 0.02) = 1.122 */
const PER_HOUR_ONE_CLICKER = 3600 * 0.1 * 1.122;

/** A new save (one Level 1 chicken, T = 1) with `clickers` Level 1 auto-clickers */
function withClickers(clickers: number, change: Partial<SaveGame> = {}): SaveGame {
  const save = newSave();
  return {
    ...save,
    units: { ...save.units, clicker: save.units.clicker.with(0, clickers) },
    ...change,
  };
}

describe('offline earnings applied to a save (§5.2)', () => {
  it('pays T × (Σ clicker power / interval) × the expected critical and double click value × time', () => {
    const { save, summary } = applyOfflineEarnings(withClickers(1), HOUR);
    expect(summary).toEqual({
      seconds: 3600,
      eggs: expect.closeTo(PER_HOUR_ONE_CLICKER, 9),
      goldenEggs: 0,
    });
    expect(save.eggs).toBeCloseTo(PER_HOUR_ONE_CLICKER, 9);
  });

  it('uses the clicker power of every level, the chickens of the coop and the prestige multiplier', () => {
    const save = withClickers(0, {
      units: {
        chicken: newSave().units.chicken.with(1, 1),
        clicker: newSave().units.clicker.with(1, 2),
      },
      prestigePointsTaken: 10,
    });
    // T = (1 + 4) × 1.75, Σ power = 2 × 4
    const { summary } = applyOfflineEarnings(save, HOUR);
    expect(summary!.eggs).toBeCloseTo(5 * 1.75 * 8 * PER_HOUR_ONE_CLICKER, 6);
  });

  it('applies the clicker upgrades: a shorter interval and better critical and double clicks', () => {
    const save = withClickers(1, {
      upgrades: {
        clickerInterval: 10,
        clickerCritChance: 5,
        clickerCritMultiplier: 2,
        clickerDoubleChance: 3,
      },
    });
    // 5 s interval; crit 10% at 4x, double 5%
    const expected = 3600 * 0.2 * (1 + 0.1 * 3) * 1.05;
    expect(applyOfflineEarnings(save, HOUR).summary!.eggs).toBeCloseTo(expected, 6);
  });

  it('stops at 4 hours, and at 12 hours with all 8 tiers of the offline upgrade', () => {
    expect(applyOfflineEarnings(withClickers(1), 20 * HOUR).summary!.seconds).toBe(4 * 3600);
    expect(applyOfflineEarnings(withClickers(1), 20 * HOUR).summary!.eggs).toBeCloseTo(
      4 * PER_HOUR_ONE_CLICKER,
      6,
    );
    const three = withClickers(1, { upgrades: { offlineLimit: 3 } });
    expect(applyOfflineEarnings(three, 20 * HOUR).summary!.seconds).toBe(7 * 3600);
    const all = withClickers(1, { upgrades: { offlineLimit: 8 } });
    expect(applyOfflineEarnings(all, 20 * HOUR).summary!.seconds).toBe(12 * 3600);
    expect(applyOfflineEarnings(all, 5 * HOUR).summary!.seconds).toBe(5 * 3600);
  });

  it('ignores the combo, an active feed and the manual click upgrades', () => {
    const plain = applyOfflineEarnings(withClickers(1), HOUR).summary!.eggs;
    const fed = withClickers(1, {
      feed: {
        active: { id: 'mystery', seed: 1, endsAt: Number.MAX_SAFE_INTEGER },
        cooldownEndsAt: null,
      },
      upgrades: {
        comboCap: 5,
        manualCritChance: 10,
        manualCritMultiplier: 10,
        manualDoubleChance: 10,
      },
    });
    expect(applyOfflineEarnings(fed, HOUR).summary!.eggs).toBe(plain);
  });

  it('counts the eggs as XP and pays the golden eggs of every level crossed', () => {
    const before = withClickers(25, { xp: 900, goldenEggs: 3, eggs: 10 });
    const { save, summary } = applyOfflineEarnings(before, 4 * HOUR);
    const eggs = 25 * 4 * PER_HOUR_ONE_CLICKER;
    expect(save.xp).toBeCloseTo(900 + eggs, 6);
    expect(save.eggs).toBeCloseTo(10 + eggs, 6);
    const reward = levelRewardsBetweenXp(900, save.xp);
    expect(reward).toBeGreaterThan(1);
    expect(summary!.goldenEggs).toBe(reward);
    expect(save.goldenEggs).toBe(3 + reward);
  });

  it('gives nothing without an auto-clicker, without time, or for a time in the future', () => {
    const none = newSave();
    expect(applyOfflineEarnings(none, HOUR)).toEqual({ save: none, summary: null });
    const one = withClickers(1);
    expect(applyOfflineEarnings(one, 0)).toEqual({ save: one, summary: null });
    expect(applyOfflineEarnings(one, -HOUR)).toEqual({ save: one, summary: null });
  });

  it('gives nothing to a coop over capacity (25 auto-clickers, 50 chickens) or for a result that is not finite', () => {
    const clickers = withClickers(26);
    expect(applyOfflineEarnings(clickers, HOUR)).toEqual({ save: clickers, summary: null });
    const chickens = withClickers(1, {
      units: {
        chicken: newSave().units.chicken.with(0, 51),
        clicker: newSave().units.clicker.with(0, 1),
      },
    });
    expect(applyOfflineEarnings(chickens, HOUR)).toEqual({ save: chickens, summary: null });
    expect(applyOfflineEarnings(withClickers(25), HOUR).summary).not.toBeNull();
    // The schema allows no Infinity, but the rule must not hand one back to a caller that passes it
    const endless = withClickers(1, { xp: Infinity });
    expect(applyOfflineEarnings(endless, HOUR)).toEqual({ save: endless, summary: null });
    // Prestige points beyond a safe integer (the schema refuses them too) are refused, not paid
    expect(() =>
      applyOfflineEarnings(withClickers(1, { prestigePointsTaken: 1e307 }), HOUR),
    ).toThrow(RangeError);
  });

  it('keeps every other field and does not change the save passed in', () => {
    const before = withClickers(1, { manualClicks: 7, achievements: ['first'] });
    const copy = structuredClone(before);
    const { save } = applyOfflineEarnings(before, HOUR);
    expect(before).toEqual(copy);
    expect({ ...save, eggs: 0, xp: 0, goldenEggs: 0 }).toEqual({
      ...before,
      eggs: 0,
      xp: 0,
      goldenEggs: 0,
    });
  });
});

describe('the upgrade tiers of a save', () => {
  it('fills in tier 0, caps a tier above the maximum and ignores unknown ids', () => {
    const tiers = upgradeTiersOf({ offlineLimit: 99, clickerInterval: 2, fromTheFuture: 3 });
    expect(tiers.offlineLimit).toBe(8);
    expect(tiers.clickerInterval).toBe(2);
    expect(tiers.comboCap).toBe(0);
    expect('fromTheFuture' in tiers).toBe(false);
  });
});

describe('the income a second of the auto-clickers (top bar, §1)', () => {
  it('is the offline rule for one second, with the upgrades and without a feed', () => {
    expect(autoIncomePerSecond(newSave())).toBe(0);
    expect(autoIncomePerSecond(withClickers(25))).toBeCloseTo(2.805, 12);
    const fed = withClickers(25, {
      upgrades: { clickerInterval: 10 },
      feed: {
        active: { id: 'worm', seed: 1, endsAt: Number.MAX_SAFE_INTEGER },
        cooldownEndsAt: null,
      },
    });
    expect(autoIncomePerSecond(fed)).toBeCloseTo(5.61, 12);
  });
});
