import { describe, expect, it } from 'vitest';
import {
  gainXp,
  levelRewardsBetweenXp,
  newPlayerProgress,
  noUpgrades,
  prestige,
  prestigeGain,
  type PlayerProgress,
} from '../src/index.js';

const E_MIN = 50_000;
const withXp = (xp: number, extra: Partial<PlayerProgress> = {}): PlayerProgress => ({
  ...newPlayerProgress(),
  xp,
  ...extra,
});

describe('newPlayerProgress', () => {
  it('starts with nothing', () => {
    expect(newPlayerProgress()).toEqual({
      xp: 0,
      goldenEggs: 0,
      prestigePoints: 0,
      prestigeCount: 0,
      upgrades: noUpgrades(),
    });
  });
});

describe('gainXp (§5.1)', () => {
  it('pays 2 golden eggs for level 2 at 1,000 XP', () => {
    expect(gainXp(newPlayerProgress(), 1_000)).toMatchObject({ xp: 1_000, goldenEggs: 2 });
  });

  it('pays every level crossed at once: 2 + 4 + 8 at 9,000 XP', () => {
    expect(gainXp(newPlayerProgress(), 9_000).goldenEggs).toBe(14);
  });

  it('pays each level once however the XP arrives', () => {
    const split = gainXp(gainXp(newPlayerProgress(), 999), 1);
    expect(split).toEqual(gainXp(newPlayerProgress(), 1_000));
    const many = Array.from({ length: 100 }, () => 100).reduce(
      (p, eggs) => gainXp(p, eggs),
      newPlayerProgress(),
    );
    expect(many.goldenEggs).toBe(levelRewardsBetweenXp(0, 10_000));
  });

  it('returns the same object for 0 eggs', () => {
    const player = withXp(500);
    expect(gainXp(player, 0)).toBe(player);
  });

  it.each([-1, NaN, Infinity])('refuses %s eggs', (eggs) => {
    expect(() => gainXp(newPlayerProgress(), eggs)).toThrow(RangeError);
  });

  it('does not change its input', () => {
    const player = Object.freeze(withXp(900));
    expect(gainXp(player, 200)).not.toBe(player);
    expect(player.xp).toBe(900);
  });

  it('works past 10^18 XP', () => {
    const player = gainXp(withXp(1e18), 1e18);
    expect(player.xp).toBe(2e18);
    expect(player.goldenEggs).toBe(levelRewardsBetweenXp(1e18, 2e18));
  });
});

describe('prestigeGain and prestige (§4.2)', () => {
  it('gives nothing without a Level 6 chicken this round', () => {
    expect(prestigeGain(withXp(E_MIN), 5, E_MIN)).toBe(0);
  });

  it('gives 10 points at XP = E_min with a Level 6 chicken', () => {
    expect(prestigeGain(withXp(E_MIN), 6, E_MIN)).toBe(10);
  });

  it('takes the points and keeps XP and golden eggs', () => {
    const player = withXp(E_MIN, { goldenEggs: 7 });
    expect(prestige(player, 6, E_MIN)).toEqual({
      xp: E_MIN,
      goldenEggs: 7,
      prestigePoints: 10,
      prestigeCount: 1,
      upgrades: noUpgrades(),
    });
  });

  it('keeps bought upgrades and the golden eggs left', () => {
    const player = withXp(E_MIN, { goldenEggs: 7, upgrades: { ...noUpgrades(), comboCap: 2 } });
    const after = prestige(player, 6, E_MIN);
    expect(after.upgrades).toEqual(player.upgrades);
    expect(after.goldenEggs).toBe(7);
  });

  it('returns the same object when there is nothing to take', () => {
    const once = prestige(withXp(E_MIN), 6, E_MIN);
    expect(prestige(once, 6, E_MIN)).toBe(once);
    const early = withXp(E_MIN);
    expect(prestige(early, 5, E_MIN)).toBe(early);
  });

  it('pays only the new points: 4 × E_min with 10 taken gives 10 more (20 in total)', () => {
    const player = withXp(4 * E_MIN, { prestigePoints: 10, prestigeCount: 1 });
    expect(prestigeGain(player, 6, E_MIN)).toBe(10);
    expect(prestige(player, 6, E_MIN)).toMatchObject({ prestigePoints: 20, prestigeCount: 2 });
  });

  it.each([0, -5, NaN])('refuses E_min %s', (eMin) => {
    expect(() => prestigeGain(withXp(100), 6, eMin)).toThrow(RangeError);
    expect(() => prestigeGain(withXp(100), 1, eMin)).toThrow(RangeError);
  });
});
