import {
  UPGRADES,
  UPGRADE_IDS,
  levelForGoldenEggs,
  newPlayerProgress,
  nextLevelXp,
  noUpgrades,
  upgradesCost,
  type PlayerProgress,
  type UpgradeTiers,
} from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG, TARGETS, seededRng } from '../src/model.js';
import {
  bonusSweepTable,
  checkTargets,
  roundRatios,
  runTable,
  seedSummary,
  targetsTable,
} from '../src/report.js';
import { simulateRound } from '../src/simulate-round.js';
import type { RoundResult, UpgradePurchase } from '../src/simulate-round.js';
import type { RunResult, RunRound } from '../src/simulate-run.js';

interface Times {
  l3?: number | null;
  l4?: number | null;
  l6: number | null;
  /** Full round time until its prestige; default: l6 */
  seconds?: number | null;
  /** Second this round was back at the previous round's prestige point; default: never */
  mark?: number | null;
  locked?: boolean;
}

/** A real (very short) round: the fixtures below override only what the report reads. */
const base = simulateRound(DEFAULT_CONFIG, { rng: seededRng(1), maxSeconds: 5 });

/** A finished round with the given first-reached times (seconds), increasing with the level. */
function round(
  n: number,
  t: Times,
  player: PlayerProgress = { ...newPlayerProgress(), prestigeCount: n },
  extra: { probe?: RoundResult; bought?: UpgradePurchase[] } = {},
): RunRound {
  const l3 = t.l3 ?? 100;
  const l4 = t.l4 ?? l3 + 100;
  const chickenLevelSeconds = [0, 1, l3, l4, l4 + 100, t.l6, null, null, null, null];
  const result = {
    ...base,
    chickenLevelSeconds,
    seconds: t.seconds === undefined ? t.l6 : t.seconds,
    eggMarkSeconds: t.mark ?? null,
    locked: t.locked ?? false,
    player,
    upgradesBought: extra.bought ?? [],
  };
  return {
    round: n,
    multiplier: 1 + 0.1 * (n - 1),
    result,
    pointsGained: 10,
    player,
    probe: extra.probe,
  };
}

const runOf = (...rounds: RunRound[]): RunResult => ({
  seed: 1,
  eMin: 1000,
  eMinMeasured: true,
  probeSeconds: TARGETS.laterRoundMaxSeconds,
  rounds,
});

/** The same run, probed for a different time. */
const probedFor = (run: RunResult, probeSeconds: number): RunResult => ({ ...run, probeSeconds });

const find = (run: RunResult, text: string) =>
  checkTargets(run).find((c) => c.target.includes(text));

describe('checkTargets', () => {
  it.each([
    [599, true],
    [600, true],
    [601, false],
  ])('Level 3 at %i s passes: %s', (l3, pass) => {
    const check = find(runOf(round(1, { l3, l6: 4000 })), 'Level 3');
    expect(check?.pass).toBe(pass);
    expect(check?.value).toContain('Level 4');
  });

  it.each([
    [3599, false],
    [3600, true],
    [5400, true],
    [5401, false],
    [null, false],
  ])('round 1 Level 6 at %s s passes: %s', (l6, pass) => {
    const check = find(runOf(round(1, { l6 })), 'Round 1 Level 6');
    expect(check?.pass).toBe(pass);
  });

  it.each([
    [0.4, true],
    [1 / 3, true],
    [0.5, true],
    [0.6, false],
    [0.3, false],
  ])('round 2 back at the prestige point at %d of round 1 passes: %s', (ratio, pass) => {
    const second = round(2, { l6: 300, mark: 6000 * ratio });
    const check = find(runOf(round(1, { l6: 4000, seconds: 6000 }), second), 'Round 2');
    expect(check?.pass).toBe(pass);
    expect(check?.target).toBe(
      "Round 2 back at round 1's prestige point at 0.33–0.50x of its time",
    );
  });

  it('measures against the previous round time, not its Level 6 time', () => {
    const check = find(
      runOf(round(1, { l6: 100, seconds: 1000 }), round(2, { l6: 100, mark: 400 })),
      'Round 2',
    );
    expect(check).toMatchObject({ pass: true, value: '0.40x' });
  });

  it('fails a round that never got back to the prestige point, shown as a dash', () => {
    const check = find(runOf(round(1, { l6: 4000 }), round(2, { l6: 300, mark: null })), 'Round 2');
    expect(check).toMatchObject({ pass: false, value: '—' });
  });

  it('has one ratio row per later round and fails when any round was locked', () => {
    const fine = runOf(
      round(1, { l6: 4000 }),
      round(2, { l6: 1600, mark: 1600 }),
      round(3, { l6: 640, mark: 640 }),
    );
    expect(checkTargets(fine).filter((c) => c.target.includes('back at round'))).toHaveLength(2);
    expect(find(fine, 'locked')?.pass).toBe(true);
    const locked = runOf(round(1, { l6: 4000 }), round(2, { l6: 1600, locked: true }));
    expect(find(locked, 'locked')?.pass).toBe(false);
  });

  it('takes its limits from TARGETS', () => {
    expect(TARGETS.level3MaxSeconds).toBe(600);
    expect([TARGETS.firstPrestigeMinSeconds, TARGETS.firstPrestigeMaxSeconds]).toEqual([
      3600, 5400,
    ]);
  });
});

/** A round played on: first-reached times of Levels 7, 8 and 10 (null = never). */
const probe = (l7: number | null, l8: number | null, l10: number | null = null): RoundResult => ({
  ...base,
  chickenLevelSeconds: [0, 1, 2, 3, 4, 5, l7, l8, null, l10],
});

const merge = (second: number): UpgradePurchase[] => [{ second, id: 'chickenAutoMerge', tier: 1 }];

describe('checkTargets: rounds played on', () => {
  const limit = TARGETS.laterRoundMaxSeconds;
  const played = (p?: RoundResult) =>
    find(runOf(round(1, { l6: 4000 }, undefined, { probe: p })), 'played on');

  it.each([
    [limit, true],
    [limit + 1, false],
    [null, false],
  ])('Level 8 at %s s passes: %s', (l8, pass) => {
    expect(played(probe(1000, l8))?.pass).toBe(pass);
  });

  it('shows Levels 7 and 8 with a dash for a level never reached', () => {
    expect(played(probe(3600, null))?.value).toBe('L7 1:00:00 / L8 —');
  });

  it('is info with a dash when probes are off', () => {
    expect(played(undefined)).toMatchObject({ pass: null, value: '—' });
  });

  it('is info, not a failure, when the probe was shorter than the limit and never got there', () => {
    const run = probedFor(
      runOf(round(1, { l6: 4000 }, undefined, { probe: probe(1, null) })),
      7200,
    );
    expect(find(run, 'played on')).toMatchObject({ pass: null, value: 'probe too short (2h)' });
    const reached = probedFor(
      runOf(round(1, { l6: 4000 }, undefined, { probe: probe(1, 5) })),
      7200,
    );
    expect(find(reached, 'played on')?.pass).toBe(true);
  });
});

describe('checkTargets: Level 10 after a few prestiges', () => {
  const noL10 = (n: number) => round(n, { l6: 4000 }, undefined, { probe: probe(1, 2) });
  const withL10 = (n: number) => round(n, { l6: 4000 }, undefined, { probe: probe(1, 2, 7200) });
  const row = (...rounds: RunRound[]) => find(runOf(...rounds), 'Level 10');

  it('passes when the first probe that reaches Level 10 comes after at most 5 prestiges', () => {
    expect(row(noL10(1), withL10(2))).toMatchObject({ pass: true });
    expect(row(noL10(1), withL10(2))?.value).toContain('2 prestiges');
    expect(row(noL10(1), noL10(2), noL10(3), noL10(4), withL10(5))?.pass).toBe(true);
  });

  it('fails when it takes 6 prestiges or never happens within 5 probes', () => {
    const five = [1, 2, 3, 4, 5].map(noL10);
    expect(row(...five, withL10(6))?.pass).toBe(false);
    expect(row(...five)?.pass).toBe(false);
  });

  it('is info while fewer than 5 probes show no Level 10, and when probes are off', () => {
    expect(row(noL10(1), noL10(2))?.pass).toBeNull();
    expect(row(round(1, { l6: 4000 }))).toMatchObject({ pass: null, value: '—' });
  });

  it('is info, not a failure, when the probes were shorter than the limit', () => {
    const five = probedFor(runOf(...[1, 2, 3, 4, 5].map(noL10)), 3600);
    expect(find(five, 'Level 10')).toMatchObject({ pass: null, value: 'probe too short (1h)' });
    const reached = probedFor(runOf(noL10(1), withL10(2)), 3600);
    expect(find(reached, 'Level 10')?.pass).toBe(true);
  });

  it('says the limit of 5 prestiges is a PO assumption', () => {
    expect(row(noL10(1))?.target).toContain('(PO assumption)');
  });
});

describe('checkTargets: chicken auto-merge around the first prestige', () => {
  const row = (...rounds: RunRound[]) => find(runOf(...rounds), 'auto-merge');
  const bought = (n: number, second: number, l6: number | null = 4000) =>
    round(n, { l6 }, undefined, { bought: merge(second) });

  it('passes in round 1 only from half of the Level 6 time of round 1 on, and calls an earlier buy too early', () => {
    const min = TARGETS.autoMergeMinShareOfRound1 * 4000;
    expect(row(bought(1, min, 4000))?.pass).toBe(true);
    expect(row(bought(1, 5000, 4000))?.value).toBe('round 1 at 1:23:20');
    expect(row(bought(1, min - 1, 4000))).toMatchObject({
      pass: false,
      value: 'round 1 at 33:19 (too early)',
    });
  });

  it('fails in round 1 when its Level 6 was never reached', () => {
    expect(row(bought(1, 5000, null))?.pass).toBe(false);
  });

  it('passes in round 2 before its Level 6 and fails after it or without one', () => {
    const one = round(1, { l6: 4000 });
    expect(row(one, bought(2, 1000, 1500))?.pass).toBe(true);
    expect(row(one, bought(2, 1500, 1500))?.pass).toBe(true);
    expect(row(one, bought(2, 1501, 1500))?.pass).toBe(false);
    expect(row(one, bought(2, 10, null))?.pass).toBe(false);
  });

  it('fails in round 3', () => {
    const [one, two] = [round(1, { l6: 4000 }), round(2, { l6: 1500 })];
    expect(row(one, two, bought(3, 10, 600))?.pass).toBe(false);
  });

  it('fails when never bought in a run of 2 rounds or more, and is info in a shorter run', () => {
    const [one, two] = [round(1, { l6: 4000 }), round(2, { l6: 1500 })];
    expect(row(one, two)).toMatchObject({ pass: false, value: 'not bought' });
    expect(row(one)).toMatchObject({ pass: null, value: 'run too short' });
  });
});

describe('checkTargets: all upgrades maxed', () => {
  const full = Object.fromEntries(
    UPGRADE_IDS.map((id) => [id, UPGRADES[id].maxTier]),
  ) as unknown as UpgradeTiers;
  const level = levelForGoldenEggs(upgradesCost(full));
  const xp = nextLevelXp(level - 1);
  const ended = (xpNow: number) =>
    find(runOf(round(1, { l6: 4000 }, { ...newPlayerProgress(), xp: xpNow })), 'maxed');

  it('is info and names the level and XP the full list needs', () => {
    const check = ended(xp / 2);
    expect(check?.pass).toBeNull();
    expect(check?.value).toContain(`player level ${level}`);
    expect(check?.value).toContain('not reached');
  });

  it('says when the run got there', () => {
    expect(ended(xp)?.value).toContain('reached in round 1');
  });

  it('renders as info in the table', () => {
    const table = targetsTable([{ target: 'a', value: '—', pass: null }]);
    expect(table).toContain('| a | — | info |');
  });
});

describe('roundRatios', () => {
  it('gives the prestige-point time of each later round over the round before, null when missing', () => {
    const run = runOf(
      round(1, { l6: 4000 }),
      round(2, { l6: 300, mark: 2000 }),
      round(3, { l6: 300, mark: null }),
    );
    expect(roundRatios(run)).toEqual([0.5, null]);
    expect(roundRatios(runOf(round(1, { l6: 4000 })))).toEqual([]);
  });
});

describe('bonusSweepTable', () => {
  it('shows both ratios per bonus and marks those inside 1/3–1/2 in bold', () => {
    expect(
      bonusSweepTable([
        { bonus: 0.05, ratios: [0.62, 0.45] },
        { bonus: 0.1, ratios: [1 / 3, null] },
      ]).split('\n'),
    ).toEqual([
      '| Bonus per point | Round 2 / round 1 | Round 3 / round 2 |',
      '| --- | --- | --- |',
      '| 0.05 | 0.62x | **0.45x** |',
      '| 0.1 | **0.33x** | — |',
    ]);
  });
});

describe('tables', () => {
  const run = runOf(
    round(
      1,
      { l6: 4000 },
      { xp: 5000, goldenEggs: 12, prestigePoints: 10, prestigeCount: 1, upgrades: noUpgrades() },
    ),
    round(
      2,
      { l6: 1600, seconds: 1700, mark: 1600 },
      { xp: 20000, goldenEggs: 30, prestigePoints: 20, prestigeCount: 2, upgrades: noUpgrades() },
    ),
  );

  it('renders PASS and FAIL rows', () => {
    const table = targetsTable([
      { target: 'a', value: '1', pass: true },
      { target: 'b', value: '—', pass: false },
      { target: 'c', value: '—', pass: null },
    ]);
    expect(table.split('\n')).toEqual([
      '| Target | Value | Result |',
      '| --- | --- | --- |',
      '| a | 1 | PASS |',
      '| b | — | FAIL |',
      '| c | — | info |',
    ]);
  });

  it('shows the round timeline with a dash as the ratio of round 1', () => {
    const [head, , one, two] = runTable(run).split('\n');
    expect(head).toBe(
      '| Round | Multiplier | Round time | Level 6 at | Previous point at | Points | XP | Player level | Golden eggs |',
    );
    expect(one).toBe('| 1 | 1x | 1:06:40 | 1:06:40 | — | +10 | 5000 | 3 | 12 |');
    expect(two).toContain('| 2 | 1.1x | 28:20 | 26:40 | 0.40x | +10 | 2.00e4 | 4 | 30 |');
  });

  it('summarizes a seed by first prestige and round 2', () => {
    expect(seedSummary([run])).toBe(
      "- Seed 1: Level 6 after 1:06:40, round 2 back at 0.40x of round 1's time",
    );
    expect(seedSummary([runOf(round(1, { l6: 4000 }))])).toBe(
      "- Seed 1: Level 6 after 1:06:40, round 2 back at — of round 1's time",
    );
  });
});
