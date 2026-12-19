// A whole run (GDD §7.2): round 1 to the first prestige, then later rounds with the prestige multiplier. One
// seeded generator runs through every round; XP, golden eggs and prestige points go through shared formulas.

import {
  highestLevel,
  maxLevel,
  newPlayerProgress,
  prestige,
  prestigeMultiplier,
  type PlayerProgress,
} from '@chicken-farm/shared';
import { seededRng, type SimConfig } from './model.js';
import { simulateRound, type RoundResult } from './simulate-round.js';

export interface RunOptions {
  seed: number;
  rounds: number;
  /** Candidate E_min; when missing, round 1's XP at its first Level 6 is used (first prestige = 10 points) */
  eMin?: number;
  minPrestigePoints?: number;
  /**
   * Prestige policy for rounds 2 and later: wait for at least this share of the points already taken (default 0).
   * Round k ends at Level 6 once the gain is max(minPrestigePoints, ⌈ratio × points⌉).
   */
  prestigeGainRatio?: number;
  maxSecondsPerRound?: number;
  /** After each prestige, also play the next round on for this long without prestiging; off when missing or 0 */
  probeSeconds?: number;
}

export interface RunRound {
  round: number;
  multiplier: number;
  result: RoundResult;
  /** Points the prestige policy waited for in this round */
  requiredPoints: number;
  /** Points the prestige at the end of this round gave (0 if the round ran out of time) */
  pointsGained: number;
  /** The player after that prestige */
  player: PlayerProgress;
  /** The next round played on from `player` toward Level 10, never prestiging; only reported, not part of the run */
  probe?: RoundResult;
}

export interface RunResult {
  seed: number;
  /** null when round 1 never reached Level 6, so there was nothing to measure */
  eMin: number | null;
  eMinMeasured: boolean;
  /** Length of each probe in seconds; 0 when probes are off */
  probeSeconds: number;
  rounds: RunRound[];
}

/** Own stream per probe, so probes never disturb the main run's generator; same seed and round, same stream. */
export function probeSeed(seed: number, round: number): number {
  return (Math.imul(seed >>> 0, 0x9e3779b1) ^ Math.imul(round, 0x85ebca6b)) >>> 0;
}

export function simulateRun(config: SimConfig, options: RunOptions): RunResult {
  if (!Number.isInteger(options.rounds) || options.rounds < 1) {
    throw new RangeError('rounds must be a whole number >= 1');
  }
  if (options.eMin !== undefined && !(Number.isFinite(options.eMin) && options.eMin > 0)) {
    throw new RangeError('eMin must be finite and > 0');
  }
  const { probeSeconds = 0, prestigeGainRatio = 0 } = options;
  if (!Number.isFinite(prestigeGainRatio) || prestigeGainRatio < 0) {
    throw new RangeError('prestigeGainRatio must be finite and >= 0');
  }
  if (!Number.isFinite(probeSeconds) || probeSeconds < 0) {
    throw new RangeError('probeSeconds must be finite and >= 0');
  }
  const rng = seededRng(options.seed);
  const rounds: RunRound[] = [];
  let player = newPlayerProgress();
  let eMin = options.eMin;
  const minPoints = options.minPrestigePoints ?? 1;
  let eggMark: number | undefined;
  for (let round = 1; round <= options.rounds; round++) {
    const multiplier = prestigeMultiplier(player.prestigePoints, config.prestigeBonusPerPoint);
    const requiredPoints =
      round === 1
        ? minPoints
        : Math.max(minPoints, Math.ceil(prestigeGainRatio * player.prestigePoints));
    const result = simulateRound(config, {
      rng,
      player,
      eMin,
      minPrestigePoints: requiredPoints,
      maxSeconds: options.maxSecondsPerRound,
      eggMark,
    });
    if (result.seconds === null) {
      rounds.push({
        round,
        multiplier,
        result,
        requiredPoints,
        pointsGained: 0,
        player: result.player,
      });
      break;
    }
    eMin ??= result.player.xp;
    // TODO(feeds): chickens can die once feeds exist, so the caller must pass the highest level reached this
    // round, which needs a `highestReached` field in RoundState. Without feeds, the highest now is that level.
    const top = highestLevel(result.final.chicken.counts);
    player = prestige(result.player, top, eMin);
    const pointsGained = player.prestigePoints - result.player.prestigePoints;
    const probe =
      probeSeconds > 0
        ? simulateRound(config, {
            rng: seededRng(probeSeed(options.seed, round)),
            player,
            targetLevel: maxLevel('chicken'),
            maxSeconds: probeSeconds,
          })
        : undefined;
    // The next round is measured against the eggs this one needed for its prestige (§4.2)
    eggMark = result.eggsEarned;
    rounds.push({
      round,
      multiplier,
      result,
      requiredPoints,
      pointsGained,
      player,
      ...(probe && { probe }),
    });
  }
  return {
    seed: options.seed,
    eMin: eMin ?? null,
    eMinMeasured: options.eMin === undefined,
    probeSeconds,
    rounds,
  };
}
