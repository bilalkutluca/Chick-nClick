// The part of a player's progress that survives prestige (GDD §7.3 "Kalıcı ilerleme"): XP, golden eggs,
// prestige points and bought upgrades. Actions are pure: they return a new object and never change the one passed in.

import { BALANCE } from './data/balance.js';
import { levelRewardsBetweenXp, prestigePointsAvailable } from './progression.js';
import { noUpgrades, type UpgradeTiers } from './upgrades.js';

export interface PlayerProgress {
  /** Lifetime eggs, offline included; never reset (§5.1, §4.3) */
  xp: number;
  goldenEggs: number;
  /** Lifetime prestige points received (§4.2) */
  prestigePoints: number;
  prestigeCount: number;
  /** Permanent upgrades bought with golden eggs; they survive prestige (§4.1) */
  upgrades: UpgradeTiers;
}

export function newPlayerProgress(): PlayerProgress {
  return { xp: 0, goldenEggs: 0, prestigePoints: 0, prestigeCount: 0, upgrades: noUpgrades() };
}

/** Adds eggs to XP and pays 2^(L−1) golden eggs for every level crossed (§5.1). Same object for 0 eggs. */
export function gainXp(player: PlayerProgress, eggs: number): PlayerProgress {
  if (!Number.isFinite(eggs) || eggs < 0) {
    throw new RangeError('eggs must be finite and >= 0');
  }
  if (eggs === 0) return player;
  const xp = player.xp + eggs;
  return { ...player, xp, goldenEggs: player.goldenEggs + levelRewardsBetweenXp(player.xp, xp) };
}

/**
 * Points a prestige would give now; 0 below BALANCE.prestigeChickenLevel (button shows "+X", §4.2).
 * highestChickenLevelThisRound must be the highest level reached this round, even if that chicken has died;
 * the round state does not track it yet, so with feeds it needs a `highestReached` field.
 */
export function prestigeGain(
  player: PlayerProgress,
  highestChickenLevelThisRound: number,
  eMin: number,
): number {
  // Checked first so a bad E_min is never hidden by a round that cannot prestige yet
  const available = prestigePointsAvailable(player.xp, eMin, player.prestigePoints);
  return highestChickenLevelThisRound >= BALANCE.prestigeChickenLevel ? available : 0;
}

/** Takes the points; returns the same object when prestigeGain is 0. The caller starts newRound() (§4.3). */
export function prestige(
  player: PlayerProgress,
  highestChickenLevelThisRound: number,
  eMin: number,
): PlayerProgress {
  const gain = prestigeGain(player, highestChickenLevelThisRound, eMin);
  if (gain === 0) return player;
  return {
    ...player,
    prestigePoints: player.prestigePoints + gain,
    prestigeCount: player.prestigeCount + 1,
  };
}
