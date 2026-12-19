// Command-line flags of the simulation, validated before anything runs (see cli.ts for the flag list).

import { PRESTIGE_BONUS_PER_POINT } from '@chicken-farm/shared';
import { parseArgs } from 'node:util';

export interface CliOptions {
  seed: number;
  rounds: number;
  eMin: number | undefined;
  minPrestigePoints: number;
  json: boolean;
  /** Click-value bonus per prestige point (§4.2) */
  bonus: number;
  /** Length of the "play on" probes after each prestige, in hours; 0 = off */
  probeHours: number;
  /** Runtime budget per round; independent of game rules. */
  roundHours: number;
  /** Rounds 2+ wait for this share of the prestige points already taken; 0 = prestige at the first point */
  prestigeGainRatio: number;
}

export type ParsedOptions = { ok: true; options: CliOptions } | { ok: false; error: string };

export const MAX_ROUNDS = 30;
export const MAX_ROUND_HOURS = 24;
export const MAX_PROBE_HOURS = 24;
export const MAX_GAIN_RATIO = 10;

/** Number(text), or NaN for an empty string (Number('') would be 0). */
const toNumber = (text: string): number => (text.trim() === '' ? NaN : Number(text));

function check(flag: string, text: string, valid: (n: number) => boolean, rule: string): number {
  const n = toNumber(text);
  if (!valid(n)) throw new RangeError(`${flag} must be ${rule}, got "${text}"`);
  return n;
}

export function parseCliOptions(argv: string[]): ParsedOptions {
  try {
    const { values } = parseArgs({
      args: argv,
      options: {
        seed: { type: 'string', default: '1' },
        rounds: { type: 'string', default: '5' },
        emin: { type: 'string' },
        'min-points': { type: 'string', default: '1' },
        json: { type: 'boolean', default: false },
        bonus: { type: 'string', default: String(PRESTIGE_BONUS_PER_POINT) },
        'probe-hours': { type: 'string', default: '6' },
        'round-hours': { type: 'string', default: '6' },
        'gain-ratio': { type: 'string', default: '1' },
      },
    });
    return {
      ok: true,
      options: {
        seed: check(
          '--seed',
          values.seed,
          (n) => Number.isSafeInteger(n) && n >= 0,
          'a whole number >= 0',
        ),
        rounds: check(
          '--rounds',
          values.rounds,
          (n) => Number.isInteger(n) && n >= 1 && n <= MAX_ROUNDS,
          `a whole number from 1 to ${MAX_ROUNDS}`,
        ),
        eMin:
          values.emin === undefined
            ? undefined
            : check('--emin', values.emin, (n) => Number.isFinite(n) && n > 0, 'a number > 0'),
        minPrestigePoints: check(
          '--min-points',
          values['min-points'],
          (n) => Number.isSafeInteger(n) && n >= 0,
          'a whole number >= 0',
        ),
        json: values.json,
        bonus: check('--bonus', values.bonus, (n) => Number.isFinite(n) && n > 0, 'a number > 0'),
        probeHours: check(
          '--probe-hours',
          values['probe-hours'],
          (n) => Number.isFinite(n) && n >= 0 && n <= MAX_PROBE_HOURS,
          `a number from 0 to ${MAX_PROBE_HOURS}`,
        ),
        roundHours: check(
          '--round-hours',
          values['round-hours'],
          (n) => Number.isFinite(n) && n > 0 && n <= MAX_ROUND_HOURS,
          `a number > 0 and <= ${MAX_ROUND_HOURS}`,
        ),
        prestigeGainRatio: check(
          '--gain-ratio',
          values['gain-ratio'],
          (n) => Number.isFinite(n) && n >= 0 && n <= MAX_GAIN_RATIO,
          `a number from 0 to ${MAX_GAIN_RATIO}`,
        ),
      },
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
