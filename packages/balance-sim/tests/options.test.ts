import { PRESTIGE_BONUS_PER_POINT } from '@chicken-farm/shared';
import { describe, expect, it } from 'vitest';
import { parseCliOptions } from '../src/options.js';

const ok = (...argv: string[]) => {
  const parsed = parseCliOptions(argv);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.options;
};

describe('parseCliOptions', () => {
  it('has defaults for every flag', () => {
    expect(ok()).toEqual({
      seed: 1,
      rounds: 5,
      eMin: undefined,
      minPrestigePoints: 1,
      json: false,
      bonus: PRESTIGE_BONUS_PER_POINT,
      probeHours: 6,
      roundHours: 6,
      prestigeGainRatio: 1,
    });
  });

  it('reads each flag', () => {
    expect(
      ok('--seed', '0', '--rounds', '20', '--emin', '2e6', '--min-points', '0', '--json'),
    ).toMatchObject({ seed: 0, rounds: 20, eMin: 2e6, minPrestigePoints: 0, json: true });
    expect(ok('--emin', '0.5').eMin).toBe(0.5);
  });

  it('reads the prestige bonus and the probe length, where 0 hours turns probes off', () => {
    expect(ok('--bonus', '0.075', '--probe-hours', '2.5')).toMatchObject({
      bonus: 0.075,
      probeHours: 2.5,
    });
    expect(ok('--probe-hours', '0').probeHours).toBe(0);
    expect(ok('--probe-hours', '24').probeHours).toBe(24);
  });

  it('reads the gain ratio from 0 to 10', () => {
    expect(ok('--gain-ratio', '0.5').prestigeGainRatio).toBe(0.5);
    expect(ok('--gain-ratio', '0').prestigeGainRatio).toBe(0);
    expect(ok('--gain-ratio', '10').prestigeGainRatio).toBe(10);
  });

  it.each([
    ['--seed', 'abc'],
    ['--seed', '-1'],
    ['--seed', '1.5'],
    ['--seed', ''],
    ['--seed', '1e30'],
    ['--rounds', 'abc'],
    ['--rounds', '0'],
    ['--rounds', '-3'],
    ['--rounds', '1.5'],
    ['--rounds', '31'],
    ['--rounds', '1e9'],
    ['--emin', 'abc'],
    ['--emin', '0'],
    ['--emin', '-5'],
    ['--emin', 'Infinity'],
    ['--emin', ''],
    ['--bonus', 'abc'],
    ['--bonus', '0'],
    ['--bonus', '-0.1'],
    ['--bonus', 'Infinity'],
    ['--bonus', ''],
    ['--probe-hours', 'abc'],
    ['--probe-hours', '-1'],
    ['--probe-hours', 'Infinity'],
    ['--probe-hours', '24.5'],
    ['--probe-hours', '1e9'],
    ['--probe-hours', ''],
    ['--round-hours', '0'],
    ['--round-hours', '24.1'],
    ['--round-hours', 'Infinity'],
    ['--round-hours', ''],
    ['--gain-ratio', 'abc'],
    ['--gain-ratio', '-0.1'],
    ['--gain-ratio', 'Infinity'],
    ['--gain-ratio', '10.5'],
    ['--gain-ratio', ''],
    ['--min-points', 'abc'],
    ['--min-points', '-1'],
    ['--min-points', '1.5'],
  ])('refuses %s %s with a message naming the flag', (flag, value) => {
    const parsed = parseCliOptions([flag, value]);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain(flag);
  });

  it('refuses unknown flags and missing values', () => {
    expect(parseCliOptions(['--bogus']).ok).toBe(false);
    expect(parseCliOptions(['--seed']).ok).toBe(false);
  });
});

it('accepts the longer late-game run budget without changing the default budget', () => {
  expect(ok('--rounds', '28', '--round-hours', '24')).toMatchObject({ rounds: 28, roundHours: 24 });
});
