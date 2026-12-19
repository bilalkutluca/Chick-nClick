import {
  UPGRADES,
  levelRewardsBetweenXp,
  newPlayerProgress,
  noUpgrades,
  prestigeGain,
  upgradesCost,
  type PlayerProgress,
  type UpgradeTiers,
} from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, NO_SPENDING, seededRng } from '../src/model.js';
import { UPGRADE_PRIORITY } from '../src/data/upgrade-priority.js';
import {
  describeModel,
  formatDuration,
  formatEggs,
  roundReport,
  sweepTable,
} from '../src/report.js';
import { simulateRound } from '../src/simulate-round.js';

describe('seededRng', () => {
  it('replays the same numbers in [0, 1) for the same seed', () => {
    const a = seededRng(42);
    const b = seededRng(42);
    const numbers = Array.from({ length: 1000 }, () => a());
    expect(Array.from({ length: 1000 }, () => b())).toEqual(numbers);
    expect(numbers.every((n) => n >= 0 && n < 1)).toBe(true);
    expect(seededRng(43)()).not.toBe(numbers[0]);
  });
});

describe('simulateRound', () => {
  const PLAIN = { ...DEFAULT_CONFIG, ...NO_SPENDING };
  const run = simulateRound(PLAIN, { rng: seededRng(1) });

  it('reaches Level 6 and passes every level before it in order', () => {
    const times = run.chickenLevelSeconds.slice(0, 6);
    expect(times).not.toContain(null);
    expect([...times].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(times);
    expect(run.seconds).toBe(times[5]);
  });

  it('is the same run again for the same seed', () => {
    expect(simulateRound(PLAIN, { rng: seededRng(1) })).toEqual(run);
  });

  it('counts every egg once and never spends more than it earned', () => {
    expect(run.manualEggs + run.autoEggs).toBeCloseTo(run.eggsEarned, 0);
    expect(run.final.eggs).toBeGreaterThanOrEqual(0);
    expect(run.final.eggs).toBeLessThanOrEqual(run.eggsEarned);
  });

  it('needs at least 243 Level 1 chickens for Level 6, and every merge press turns 3 units into 1 (§4.2)', () => {
    // Rules of the game, not of the player model: the round starts with one chicken, and a merge
    // removes two units, so presses = (units ever owned − units left) / 2 for both kinds together
    const chickensOwned = 1 + run.final.chicken.bought;
    expect(chickensOwned).toBeGreaterThanOrEqual(243);
    const unitsLeft = [...run.final.chicken.counts, ...run.final.clicker.counts].reduce(
      (a, b) => a + b,
    );
    expect(run.mergePresses).toBe((chickensOwned + run.final.clicker.bought - unitsLeft) / 2);
  });

  it('never locks the coop with 50 places (§3.4)', () => {
    expect(run.locked).toBe(false);
  });

  it('without merge presses the coop fills up and the round stalls, though a merge is still possible', () => {
    const stuck = simulateRound(
      { ...PLAIN, mergePressesPerSecond: 0 },
      { rng: seededRng(1), maxSeconds: 1800 },
    );
    expect(stuck.final.chicken.counts[0]).toBe(50);
    expect(stuck.chickenLevelSeconds[1]).toBeNull();
    expect(stuck.seconds).toBeNull();
    // Locked (§3.4) means full with nothing to merge, which 50 places rule out
    expect(stuck.locked).toBe(false);
  });

  it('takes longer with a higher price base', () => {
    const cheap = simulateRound(
      { ...PLAIN, chickenPriceBase: 3, clickerPriceBase: 30 },
      { rng: seededRng(1) },
    );
    const dear = simulateRound(
      { ...PLAIN, chickenPriceBase: 6, clickerPriceBase: 60 },
      { rng: seededRng(1) },
    );
    expect(cheap.seconds).toBeLessThan(dear.seconds ?? Infinity);
  });

  it('tracks XP and golden eggs through the shared formulas', () => {
    expect(run.player.xp).toBe(run.eggsEarned);
    expect(run.player.goldenEggs).toBe(levelRewardsBetweenXp(0, run.eggsEarned));
  });

  it('reaches Level 6 sooner with prestige points (§4.2)', () => {
    const player: PlayerProgress = {
      xp: 1e6,
      goldenEggs: 0,
      prestigePoints: 10,
      prestigeCount: 1,
      upgrades: noUpgrades(),
    };
    const boosted = simulateRound(PLAIN, { rng: seededRng(1), player });
    expect(boosted.seconds).toBeLessThan(run.seconds ?? Infinity);
    expect(boosted.player.xp).toBeCloseTo(1e6 + boosted.eggsEarned, 0);
  });

  it('with E_min keeps playing past Level 6 until a prestige would pay a point', () => {
    const xp = 1e9; // the round's own ~4e7 eggs are not enough for 1.21 × E_min
    const player: PlayerProgress = {
      xp,
      goldenEggs: 0,
      prestigePoints: 10,
      prestigeCount: 1,
      upgrades: noUpgrades(),
    };
    const waiting = simulateRound(PLAIN, { rng: seededRng(1), player, eMin: xp });
    const boosted = simulateRound(PLAIN, { rng: seededRng(1), player });
    expect(boosted.seconds).toBeLessThan(waiting.seconds ?? Infinity);
    expect(waiting.seconds).toBeGreaterThan(waiting.chickenLevelSeconds[5] ?? Infinity);
    expect(prestigeGain(waiting.player, 6, xp)).toBeGreaterThanOrEqual(1);
  });

  it('gives up when the prestige policy cannot be met in time, though Level 6 was reached', () => {
    const stalled = simulateRound(PLAIN, {
      rng: seededRng(1),
      eMin: 1,
      minPrestigePoints: 1e6,
      maxSeconds: 7200,
    });
    expect(stalled.seconds).toBeNull();
    expect(stalled.chickenLevelSeconds[5]).not.toBeNull();
  });

  describe('egg mark', () => {
    const times = (seconds: number): number[] => {
      // Replays the round second by second: the cumulative eggs after each second
      const eggs: number[] = [];
      for (let t = 1; t <= seconds; t++)
        eggs.push(simulateRound(PLAIN, { rng: seededRng(1), maxSeconds: t }).eggsEarned);
      return eggs;
    };

    it('is the first second at which eggsEarned reaches the mark, and changes nothing else', () => {
      const eggs = times(60);
      const mark = eggs[29]!;
      const marked = simulateRound(PLAIN, { rng: seededRng(1), eggMark: mark });
      const first = eggs.findIndex((e) => e >= mark) + 1;
      expect(marked.eggMarkSeconds).toBe(first);
      expect(first).toBeLessThanOrEqual(30);
      expect(eggs[first - 2] ?? 0).toBeLessThan(mark);
      expect({ ...marked, eggMarkSeconds: null }).toEqual(run);
    });

    it('is null without a mark, and when the round ends before the mark is reached', () => {
      expect(run.eggMarkSeconds).toBeNull();
      const never = simulateRound(PLAIN, { rng: seededRng(1), eggMark: run.eggsEarned * 2 });
      expect(never.eggMarkSeconds).toBeNull();
      expect({ ...never, eggMarkSeconds: null }).toEqual(run);
    });

    it.each([0, -1, NaN, Infinity])('refuses egg mark %s', (eggMark) => {
      expect(() => simulateRound(PLAIN, { rng: seededRng(1), eggMark })).toThrow(RangeError);
    });
  });

  it.each([0, -1, NaN, Infinity])('refuses E_min %s', (eMin) => {
    expect(() => simulateRound(PLAIN, { rng: seededRng(1), eMin })).toThrow(RangeError);
  });

  it('refuses a prestige policy with a target below the prestige level (§4.2)', () => {
    expect(() => simulateRound(PLAIN, { rng: seededRng(1), eMin: 1e6, targetLevel: 5 })).toThrow(
      RangeError,
    );
  });

  it('refuses more manual clicks per second than the game counts (§3.1)', () => {
    expect(() =>
      simulateRound({ ...PLAIN, manualClicksPerSecond: 21 }, { rng: seededRng(1) }),
    ).toThrow(RangeError);
  });
});

describe('report', () => {
  it.each([
    [0, '0:00'],
    [65, '1:05'],
    [3725, '1:02:05'],
    [59.6, '1:00'],
    [null, '—'],
  ])('formats %s seconds as %s', (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });

  it('describes the round up to the last level reached, and the player model', () => {
    const run = simulateRound(DEFAULT_CONFIG, { rng: seededRng(1) });
    const text = roundReport(run);
    expect(text).toContain(`| 6 | ${formatDuration(run.seconds)} | — |`);
    expect(text).not.toContain('| 7 |');
    expect(text).toContain('Coop or clicker ring locked: never');
    expect(describeModel(DEFAULT_CONFIG)).toContain('5 manual clicks/s, 1 merge press/s');
    expect(describeModel(DEFAULT_CONFIG)).toContain('priority list');
    expect(text).toMatch(/Upgrades bought: \d+; chicken auto-merge (at \d+:\d\d|not bought)/);
  });

  it('writes small egg counts in full and big ones in scientific notation', () => {
    expect(formatEggs(9_999.4)).toBe('9999');
    expect(formatEggs(36_100_000)).toBe('3.61e7');
  });

  it('has a row per exponent, a column per base, and marks the 60–90 minute target', () => {
    const table = sweepTable([
      { base: 4, exponent: 2, seconds: 50 * 60 },
      { base: 5, exponent: 2, seconds: 75 * 60 },
      { base: 4, exponent: 2.1, seconds: 95 * 60 },
      { base: 5, exponent: 2.1, seconds: null },
    ]);
    expect(table.split('\n')).toEqual([
      '| Exponent \\ base | 4.00 | 5.00 |',
      '| --- | --- | --- |',
      '| 2.00 | 50 | **75** |',
      '| 2.10 | 95 | — |',
    ]);
  });
});

describe('upgrades in a round (§4.1)', () => {
  const PLAIN = { ...DEFAULT_CONFIG, ...NO_SPENDING };
  const withTiers = (tiers: Partial<UpgradeTiers>): PlayerProgress => ({
    ...newPlayerProgress(),
    upgrades: { ...noUpgrades(), ...tiers },
  });
  const run = simulateRound(DEFAULT_CONFIG, { rng: seededRng(1) });

  it('conserves golden eggs: earned = in the bank + spent on upgrades', () => {
    const { player } = run;
    expect(player.goldenEggs + upgradesCost(player.upgrades)).toBe(
      levelRewardsBetweenXp(0, player.xp),
    );
    expect(run.upgradesBought.length).toBeGreaterThan(0);
  });

  it('buys in priority order, saving for the current step', () => {
    const wanted = UPGRADE_PRIORITY.flatMap((step) =>
      Array.from({ length: step.tier }, (_, i) => ({ id: step.id, tier: i + 1 })),
    );
    const bought = run.upgradesBought.map(({ id, tier }) => ({ id, tier }));
    expect(bought.length).toBeGreaterThanOrEqual(4);
    expect(bought).toEqual(wanted.slice(0, bought.length));
    const seconds = run.upgradesBought.map((b) => b.second);
    expect([...seconds].sort((a, b) => a - b)).toEqual(seconds);
  });

  it('spends what the list leaves on the cheapest next tier', () => {
    const table = { ...UPGRADES, comboCap: { ...UPGRADES.comboCap, maxTier: 1 } };
    const spent = simulateRound(
      { ...DEFAULT_CONFIG, upgrades: table, upgradePriority: [{ id: 'comboCap', tier: 1 }] },
      { rng: seededRng(1), maxSeconds: 600 },
    );
    expect(spent.upgradesBought[0]).toMatchObject({ id: 'comboCap', tier: 1 });
    expect(spent.upgradesBought.length).toBeGreaterThan(1);
    expect(spent.upgradesBought[1]?.id).toBe('manualCritChance');
  });

  it('buys nothing with NO_SPENDING', () => {
    const plain = simulateRound(PLAIN, { rng: seededRng(1), maxSeconds: 600 });
    expect(plain.upgradesBought).toEqual([]);
    expect(plain.autoMerges).toBe(0);
    expect(plain.player.upgrades).toEqual(noUpgrades());
  });

  it('auto-merge lifts the press limit and keeps every row below 3 units', () => {
    const table = { ...UPGRADES, chickenAutoMerge: { ...UPGRADES.chickenAutoMerge, baseCost: 1 } };
    const auto = simulateRound(
      {
        ...DEFAULT_CONFIG,
        upgrades: table,
        upgradePriority: [{ id: 'chickenAutoMerge', tier: 1 }],
        spendLeftovers: false,
        mergePressesPerSecond: 0,
      },
      { rng: seededRng(1) },
    );
    expect(auto.chickenLevelSeconds[5]).not.toBeNull();
    expect(auto.autoMerges).toBeGreaterThan(0);
    expect(auto.final.chicken.counts.slice(0, 9).every((count) => count < 3)).toBe(true);
  });

  it('starts with the tiers of the player: discounts get Level 6 sooner', () => {
    const cheap = simulateRound(PLAIN, {
      rng: seededRng(1),
      player: withTiers({ chickenDiscount: 5 }),
    });
    expect(cheap.seconds).toBeLessThan(
      simulateRound(PLAIN, { rng: seededRng(1) }).seconds ?? Infinity,
    );
  });

  it('a faster clicker interval gives more auto-clicker eggs', () => {
    const options = { rng: seededRng(1), maxSeconds: 900 };
    const fast = simulateRound(PLAIN, { ...options, player: withTiers({ clickerInterval: 4 }) });
    const slow = simulateRound(PLAIN, { ...options, rng: seededRng(1) });
    expect(fast.autoEggs).toBeGreaterThan(slow.autoEggs);
  });
});
