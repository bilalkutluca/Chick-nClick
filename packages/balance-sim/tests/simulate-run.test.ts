import {
  prestigeMultiplier,
  UPGRADE_IDS,
  levelRewardsBetweenXp,
  prestigePointsAvailable,
  upgradesCost,
} from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, seededRng } from '../src/model.js';
import { checkTargets } from '../src/report.js';
import { simulateRound } from '../src/simulate-round.js';
import { probeSeed, simulateRun, type RunResult } from '../src/simulate-run.js';

describe('simulateRun', () => {
  const run = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3 });

  it('is the same run again for the same seed', () => {
    expect(simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3 })).toEqual(run);
  });

  it('measures E_min from round 1, which first reaches Level 6 and gives exactly 10 points', () => {
    const [first] = run.rounds;
    expect(run.eMinMeasured).toBe(true);
    expect(run.eMin).toBe(first?.result.player.xp);
    expect(first?.result.seconds).toBe(first?.result.chickenLevelSeconds[5]);
    expect(first?.pointsGained).toBe(10);
    expect(first?.multiplier).toBe(1);
    expect(run.rounds[1]?.multiplier).toBe(prestigeMultiplier(10));
  });

  it('adds points and a prestige to the player every round', () => {
    expect(run.rounds).toHaveLength(3);
    run.rounds.forEach((r, i) => {
      expect(r.player.prestigeCount).toBe(i + 1);
      expect(r.player.prestigePoints).toBeGreaterThan(
        i === 0 ? 0 : run.rounds[i - 1]!.player.prestigePoints,
      );
    });
  });

  it('keeps XP and golden eggs across rounds: earned = in the bank + spent on upgrades', () => {
    const last = run.rounds[2]!.player;
    const eggs = run.rounds.reduce((sum, r) => sum + r.result.eggsEarned, 0);
    expect(last.xp).toBeCloseTo(eggs, 0);
    expect(last.goldenEggs + upgradesCost(last.upgrades)).toBe(levelRewardsBetweenXp(0, last.xp));
  });

  it('starts round 2 with the tiers round 1 ended with', () => {
    const [one, two] = run.rounds;
    const before = one!.player.upgrades;
    expect(Object.values(before).some((tier) => tier > 0)).toBe(true);
    const after = two!.result.player.upgrades;
    for (const id of UPGRADE_IDS) {
      const boughtInRound2 = two!.result.upgradesBought.filter((b) => b.id === id).length;
      expect(after[id] - boughtInRound2).toBe(before[id]);
    }
  });

  it('uses a given E_min and says so', () => {
    const given = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2, eMin: 1e8 });
    expect(given.eMin).toBe(1e8);
    expect(given.eMinMeasured).toBe(false);
  });

  it('plays round 2 to Level 6 faster than round 1', () => {
    const [one, two] = run.rounds.map((r) => r.result.chickenLevelSeconds[5] ?? Infinity);
    expect(two).toBeLessThan(one ?? 0);
  });

  it('stops at a round that runs out of time, without throwing', () => {
    const stalled = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3, maxSecondsPerRound: 60 });
    expect(stalled.rounds).toHaveLength(1);
    expect(stalled.rounds[0]?.result.seconds).toBeNull();
  });

  it('gives each round the points the shared formula allows after the one before', () => {
    run.rounds.slice(1).forEach((r, i) => {
      const before = run.rounds[i]!.player;
      expect(r.pointsGained).toBe(
        prestigePointsAvailable(r.result.player.xp, run.eMin!, before.prestigePoints),
      );
      expect(r.player.prestigePoints).toBe(before.prestigePoints + r.pointsGained);
    });
  });

  it('plays every round on until the given E_min pays at least the minimum points', () => {
    const policy = simulateRun(DEFAULT_CONFIG, {
      seed: 1,
      rounds: 3,
      eMin: 1e10,
      minPrestigePoints: 2,
    });
    expect(policy.rounds).toHaveLength(3);
    policy.rounds.forEach((r) => expect(r.pointsGained).toBeGreaterThanOrEqual(2));
    const [first] = policy.rounds;
    expect(first?.result.seconds).toBeGreaterThan(first?.result.chickenLevelSeconds[5] ?? Infinity);
  });

  it('leaves E_min unmeasured (null) when round 1 never reaches Level 6', () => {
    const stalled = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2, maxSecondsPerRound: 60 });
    expect(stalled.eMin).toBeNull();
  });

  it('feeds the report: a 2-round run gets one row per target', () => {
    const labels = checkTargets(simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2 })).map(
      (c) => c.target,
    );
    expect(labels).toHaveLength(8);
    expect(labels[0]).toContain('Level 3');
    expect(labels[1]).toContain('Round 1 Level 6');
    expect(labels[2]).toContain("Round 2 back at round 1's prestige point");
    expect(labels[3]).toContain('locked');
    expect(labels.slice(4).join('|')).toMatch(/played on.*Level 10.*auto-merge.*maxed/);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('refuses %s rounds', (rounds) => {
    expect(() => simulateRun(DEFAULT_CONFIG, { seed: 1, rounds })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('refuses E_min %s', (eMin) => {
    expect(() => simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 1, eMin })).toThrow(RangeError);
  });
});

describe('simulateRun: prestige point mark and gain ratio', () => {
  const run = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3 });

  it('hands each later round the eggs the round before earned as its mark', () => {
    // Prestiging at the first point ends round 2 before it earns what round 1 did, so wait for more points
    const waited = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3, prestigeGainRatio: 1 });
    expect(waited.rounds[0]?.result.eggMarkSeconds).toBeNull();
    waited.rounds.slice(1).forEach((r, i) => {
      const mark = waited.rounds[i]!.result.eggsEarned;
      expect(r.result.eggMarkSeconds).not.toBeNull();
      expect(r.result.eggsEarned).toBeGreaterThanOrEqual(mark);
      expect(r.result.eggMarkSeconds).toBeLessThanOrEqual(r.result.seconds ?? 0);
    });
    expect(run.rounds[1]?.result.eggMarkSeconds).toBeNull();
  });

  it('keeps the run as it was with the default gain ratio of 0 and records the points required', () => {
    expect(simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 3, prestigeGainRatio: 0 })).toEqual(run);
    expect(run.rounds.map((r) => r.requiredPoints)).toEqual([1, 1, 1]);
    const strict = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2, minPrestigePoints: 3 });
    expect(strict.rounds.map((r) => r.requiredPoints)).toEqual([3, 3]);
  });

  it('with a gain ratio of 0.5 ends rounds 2 and later at half the points taken so far or more', () => {
    const ratio = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 4, prestigeGainRatio: 0.5 });
    expect(ratio.rounds[0]).toEqual(run.rounds[0]);
    ratio.rounds.slice(1).forEach((r, i) => {
      const before = ratio.rounds[i]!.player.prestigePoints;
      expect(r.requiredPoints).toBe(Math.ceil(0.5 * before));
      expect(r.pointsGained).toBeGreaterThanOrEqual(Math.ceil(0.5 * before));
    });
    expect(ratio.rounds[1]!.result.seconds).toBeGreaterThan(run.rounds[1]!.result.seconds ?? 0);
  });

  it('never requires less than the minimum points', () => {
    const floor = simulateRun(DEFAULT_CONFIG, {
      seed: 1,
      rounds: 2,
      prestigeGainRatio: 0.1,
      minPrestigePoints: 4,
    });
    expect(floor.rounds[1]?.requiredPoints).toBe(4);
  });

  it.each([-1, NaN, Infinity])('refuses gain ratio %s', (prestigeGainRatio) => {
    expect(() => simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 1, prestigeGainRatio })).toThrow(
      RangeError,
    );
  });
});

describe('simulateRun with probes', () => {
  const options = { seed: 1, rounds: 2, probeSeconds: 7200 };
  const probed = simulateRun(DEFAULT_CONFIG, options);
  const withoutProbes = (r: RunResult): RunResult => ({
    ...r,
    probeSeconds: 0,
    rounds: r.rounds.map((round) => ({ ...round, probe: undefined })),
  });

  it('does not change the main run: it equals the run without probes', () => {
    const plain = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2 });
    expect(withoutProbes(probed)).toEqual(plain);
  });

  it('is off when probeSeconds is missing or 0', () => {
    for (const probeSeconds of [undefined, 0]) {
      const run = simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 2, probeSeconds });
      expect(run.rounds.every((r) => r.probe === undefined)).toBe(true);
      expect(run.probeSeconds).toBe(0);
    }
  });

  it('plays on after every prestige from the player the prestige left, to Level 10', () => {
    probed.rounds.forEach((r, i) => {
      const expected = simulateRound(DEFAULT_CONFIG, {
        rng: seededRng(probeSeed(options.seed, i + 1)),
        player: r.player,
        targetLevel: 10,
        maxSeconds: options.probeSeconds,
      });
      expect(r.probe).toEqual(expected);
    });
    expect(probed.probeSeconds).toBe(7200);
  });

  it('is the same probes again for the same seed, and a different stream per round and seed', () => {
    expect(simulateRun(DEFAULT_CONFIG, options).rounds.map((r) => r.probe)).toEqual(
      probed.rounds.map((r) => r.probe),
    );
    const seeds = [0, 1, 2, 3, 1000].flatMap((seed) =>
      [1, 2, 3, 4].map((round) => probeSeed(seed, round)),
    );
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(seeds.every((s) => Number.isInteger(s) && s >= 0 && s <= 0xffffffff)).toBe(true);
  });

  it('has no probe for a round that ran out of time', () => {
    const stalled = simulateRun(DEFAULT_CONFIG, { ...options, maxSecondsPerRound: 60 });
    expect(stalled.rounds[0]?.probe).toBeUndefined();
  });

  it.each([-1, NaN, Infinity])('refuses probeSeconds %s', (probeSeconds) => {
    expect(() => simulateRun(DEFAULT_CONFIG, { seed: 1, rounds: 1, probeSeconds })).toThrow(
      RangeError,
    );
  });
});

describe('simulateRun with another prestige bonus', () => {
  it('uses it for the multiplier of every later round', () => {
    const run = simulateRun(
      { ...DEFAULT_CONFIG, prestigeBonusPerPoint: 0.2 },
      { seed: 1, rounds: 2 },
    );
    expect(run.rounds[1]?.multiplier).toBe(1 + 0.2 * run.rounds[0]!.player.prestigePoints);
    expect(run.rounds[1]?.multiplier).toBe(3);
  });

  it('makes round 2 faster the higher the bonus is', () => {
    const ratio = (bonus: number): number => {
      const run = simulateRun(
        { ...DEFAULT_CONFIG, prestigeBonusPerPoint: bonus },
        { seed: 1, rounds: 2 },
      );
      const [one, two] = run.rounds.map((r) => r.result.chickenLevelSeconds[5] ?? Infinity);
      return two! / one!;
    };
    expect(ratio(0.2)).toBeLessThanOrEqual(ratio(0.05));
  });
});
