import { expect, it } from 'vitest';
import { BASE_UPGRADE_IDS, LATE_UPGRADE_IDS, UPGRADES } from '@chicken-farm/shared';
import { DEFAULT_CONFIG, seededRng } from '../src/model.js';
import { simulateRound, type UpgradePurchase } from '../src/simulate-round.js';
import { upgradeCompletion } from '../src/completion.js';
import { simulateRun, type RunResult } from '../src/simulate-run.js';
const base = simulateRound(DEFAULT_CONFIG, { rng: seededRng(1), maxSeconds: 1 });
const event = (id: UpgradePurchase['id'], second: number): UpgradePurchase => ({
  id,
  second,
  tier: UPGRADES[id].maxTier,
});
const run = (first: UpgradePurchase[], second: UpgradePurchase[], timeout = false): RunResult => ({
  seed: 1,
  eMin: 1,
  eMinMeasured: false,
  probeSeconds: 0,
  rounds: [
    {
      round: 1,
      multiplier: 1,
      requiredPoints: 1,
      pointsGained: 1,
      player: base.player,
      result: { ...base, seconds: 100, upgradesBought: first },
    },
    {
      round: 2,
      multiplier: 1,
      requiredPoints: 1,
      pointsGained: 1,
      player: base.player,
      result: { ...base, seconds: timeout ? null : 90, upgradesBought: second },
    },
  ],
});
it('reports precise original and expanded purchase timestamps rather than round end', () => {
  const original = BASE_UPGRADE_IDS.map((id) => event(id, 80));
  const late = LATE_UPGRADE_IDS.map((id) => event(id, 50));
  expect(upgradeCompletion(run(original, late))).toEqual({
    original: { seconds: 80, round: 1 },
    expanded: { seconds: 150, round: 2 },
    originalTierCount: 150,
    expandedTierCount: 168,
  });
});
it('leaves unfinished milestones null and duplicate purchase events cannot imply completion', () => {
  const original = BASE_UPGRADE_IDS.map((id) => event(id, 80));
  const result = upgradeCompletion(
    run(original, [event(LATE_UPGRADE_IDS[0], 50), event(LATE_UPGRADE_IDS[0], 50)], true),
  );
  expect(result.original).toEqual({ seconds: 80, round: 1 });
  expect(result.expanded).toBeNull();
  expect(upgradeCompletion(run([], [])).original).toBeNull();
});
it('keeps the measured first three rounds identical to a version with no late branch purchases', () => {
  const options = { seed: 1, rounds: 3, prestigeGainRatio: 1, probeSeconds: 0 };
  const baseline = {
    ...DEFAULT_CONFIG,
    upgrades: {
      ...UPGRADES,
      ...Object.fromEntries(
        LATE_UPGRADE_IDS.map((id) => [
          id,
          { ...UPGRADES[id], baseCost: Number.MAX_SAFE_INTEGER, perTier: 0 },
        ]),
      ),
    },
  };
  const before = simulateRun(baseline, options);
  const after = simulateRun(DEFAULT_CONFIG, options);
  expect(after.rounds.map((r) => r.result.seconds)).toEqual(
    before.rounds.map((r) => r.result.seconds),
  );
  expect(after.rounds[0]!.result.seconds).toBeGreaterThanOrEqual(3600);
  expect(after.rounds[0]!.result.seconds).toBeLessThanOrEqual(5400);
  expect(
    after.rounds
      .flatMap((r) => r.result.upgradesBought)
      .some((p) => UPGRADES[p.id].area === 'late'),
  ).toBe(false);
});
